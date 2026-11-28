import { SupabaseClient } from '@supabase/supabase-js';
import { db } from '../database/db';
import { listAssets } from '../repositories/assetRepository';
import {
  deleteBookmarkRecord,
  listBookmarks,
  upsertBookmarkWithTags,
} from '../repositories/bookmarkRepository';
import {
  deleteCollectionRecord,
  listCollections,
  upsertCollection,
} from '../repositories/collectionRepository';
import { formatSupabaseError, toEpochMs, toIsoString } from '../repositories/repositoryUtils';
import { deleteTagRecord, listTags, updateTagRecord } from '../repositories/tagRepository';
import {
  AppSettings,
  Bookmark,
  Collection,
  SyncEntityType,
  SyncOperation,
  SyncQueueItem,
  SyncState,
  SyncStatusSnapshot,
  TagRecord,
} from '../types';
import { isSupabaseConfigured } from '../utils/env';
import { isUuid } from '../utils/format';
import { getSupabaseClient } from '../utils/supabase';

type SyncListener = (snapshot: SyncStatusSnapshot) => void;

const listeners = new Set<SyncListener>();
let currentSnapshot: SyncStatusSnapshot = {
  state: isSupabaseConfigured() ? 'synced' : 'unconfigured',
  pendingCount: 0,
  failedCount: 0,
  lastSyncedAt: null,
  lastError: null,
};

export function isOnline(): boolean {
  if (typeof navigator === 'undefined') return true;
  return navigator.onLine !== false;
}

export function getSyncStatusSnapshot(): SyncStatusSnapshot {
  return currentSnapshot;
}

function emitStatus(patch: Partial<SyncStatusSnapshot>): void {
  currentSnapshot = { ...currentSnapshot, ...patch };
  for (const listener of listeners) {
    listener(currentSnapshot);
  }
}

export function subscribeSyncStatus(listener: SyncListener): () => void {
  listeners.add(listener);
  listener(currentSnapshot);
  return () => {
    listeners.delete(listener);
  };
}

export async function refreshSyncCounters(): Promise<SyncStatusSnapshot> {
  const configured = isSupabaseConfigured();
  if (!configured) {
    emitStatus({ state: 'unconfigured', pendingCount: 0, failedCount: 0 });
    return currentSnapshot;
  }

  const queueItems = await db.syncQueue.toArray();
  const pendingCount = queueItems.filter((q) => q.status === 'pending').length;
  const failedCount = queueItems.filter((q) => q.status === 'failed').length;

  let nextState: SyncState = 'synced';
  if (!isOnline()) {
    nextState = 'offline';
  } else if (failedCount > 0) {
    nextState = 'failed';
  } else if (pendingCount > 0) {
    nextState = 'pending';
  }

  emitStatus({
    state: nextState,
    pendingCount,
    failedCount,
  });
  return currentSnapshot;
}

export async function enqueueSyncMutation(params: {
  entityType: SyncEntityType;
  entityId: string;
  operation: SyncOperation;
  payload: unknown;
  lastError?: string;
}): Promise<void> {
  const queueId = `${params.entityType}::${params.entityId}`;
  const now = Date.now();
  const existing = await db.syncQueue.get(queueId);

  const item: SyncQueueItem = {
    id: queueId,
    entityType: params.entityType,
    entityId: params.entityId,
    operation: params.operation,
    payload: params.payload,
    status: 'pending',
    retryCount: existing ? existing.retryCount : 0,
    lastError: params.lastError,
    createdAt: existing?.createdAt ?? now,
    updatedAt: now,
  };

  await db.syncQueue.put(item);
  await refreshSyncCounters();
}

export function markSyncSuccess(): void {
  emitStatus({
    state: isSupabaseConfigured() ? (isOnline() ? 'synced' : 'offline') : 'unconfigured',
    lastSyncedAt: Date.now(),
    lastError: null,
  });
}

export function markSyncError(message: string): void {
  emitStatus({
    state: !isOnline() ? 'offline' : 'failed',
    lastError: message,
  });
}

export async function syncWorkspaceSettingsToCloud(
  settings: AppSettings,
  client?: SupabaseClient | null
): Promise<void> {
  const sb = client ?? getSupabaseClient();
  if (!sb || !isOnline()) return;

  const { error } = await sb.from('workspace_settings').upsert(
    {
      id: 'app-settings',
      default_view: settings.defaultView,
      default_sort: settings.defaultSort,
      card_density: settings.cardDensity,
      sidebar_collapsed: settings.sidebarCollapsed,
      recent_searches: settings.recentSearches,
      onboarding_dismissed: settings.onboardingDismissed,
      updated_at: toIsoString(settings.updatedAt),
    },
    { onConflict: 'id' }
  );

  if (error) {
    throw formatSupabaseError(error, 'Failed to sync workspace settings.');
  }
}

export async function fetchWorkspaceSettingsFromCloud(
  client?: SupabaseClient | null
): Promise<AppSettings | null> {
  const sb = client ?? getSupabaseClient();
  if (!sb || !isOnline()) return null;

  const { data, error } = await sb
    .from('workspace_settings')
    .select('*')
    .eq('id', 'app-settings')
    .maybeSingle();

  if (error || !data) return null;

  return {
    id: 'app-settings',
    theme: 'light',
    defaultView: data.default_view ?? 'grid',
    defaultSort: data.default_sort ?? 'newest',
    cardDensity: data.card_density ?? 'comfortable',
    sidebarCollapsed: Boolean(data.sidebar_collapsed),
    recentSearches: Array.isArray(data.recent_searches) ? data.recent_searches : [],
    onboardingDismissed: Boolean(data.onboarding_dismissed),
    updatedAt: toEpochMs(data.updated_at),
  };
}

export async function processSyncQueue(client?: SupabaseClient | null): Promise<{
  processed: number;
  failed: number;
}> {
  const sb = client ?? getSupabaseClient();
  if (!sb) {
    await refreshSyncCounters();
    return { processed: 0, failed: 0 };
  }

  if (!isOnline()) {
    await refreshSyncCounters();
    return { processed: 0, failed: 0 };
  }

  const items = await db.syncQueue.orderBy('createdAt').toArray();
  if (items.length === 0) {
    await refreshSyncCounters();
    return { processed: 0, failed: 0 };
  }

  emitStatus({ state: 'syncing', lastError: null });
  let processed = 0;
  let failed = 0;

  for (const item of items) {
    try {
      if (item.entityType === 'collection') {
        if (item.operation === 'delete') {
          if (isUuid(item.entityId)) {
            await deleteCollectionRecord(item.entityId, sb);
          }
        } else {
          const col = item.payload as Collection;
          if (isUuid(col.id)) {
            await upsertCollection(col, sb);
          }
        }
      } else if (item.entityType === 'bookmark') {
        if (item.operation === 'delete') {
          if (isUuid(item.entityId)) {
            await deleteBookmarkRecord(item.entityId, sb);
          }
        } else {
          const bm = item.payload as Bookmark;
          if (isUuid(bm.id)) {
            await upsertBookmarkWithTags(bm, sb);
          }
        }
      } else if (item.entityType === 'tag') {
        if (item.operation === 'delete') {
          if (isUuid(item.entityId)) {
            await deleteTagRecord(item.entityId, sb);
          }
        } else {
          const tagPatch = item.payload as { id: string; name?: string; color?: string | null };
          if (isUuid(tagPatch.id)) {
            await updateTagRecord(tagPatch.id, tagPatch, sb);
          }
        }
      } else if (item.entityType === 'settings') {
        await syncWorkspaceSettingsToCloud(item.payload as AppSettings, sb);
      }

      await db.syncQueue.delete(item.id);
      processed++;
    } catch (err) {
      failed++;
      const message = err instanceof Error ? err.message : 'Sync failed';
      await db.syncQueue.update(item.id, {
        status: 'failed',
        retryCount: item.retryCount + 1,
        lastError: message,
        updatedAt: Date.now(),
      });
      emitStatus({ lastError: message });
    }
  }

  await refreshSyncCounters();
  if (failed === 0) {
    emitStatus({ state: 'synced', lastSyncedAt: Date.now(), lastError: null });
  }
  return { processed, failed };
}

export async function upsertTagsIntoCache(cloudTags: TagRecord[]): Promise<void> {
  if (cloudTags.length === 0) return;
  const existingTags = await db.tags.toArray();
  const cloudTagByName = new Map(cloudTags.map((t) => [t.name, t]));
  const conflictingTagIds = existingTags
    .filter((t) => {
      const cloudMatch = cloudTagByName.get(t.name);
      return cloudMatch && cloudMatch.id !== t.id;
    })
    .map((t) => t.id);
  if (conflictingTagIds.length > 0) {
    await db.tags.bulkDelete(conflictingTagIds);
  }
  await db.tags.bulkPut(cloudTags);
}

export async function pullCloudToCache(client?: SupabaseClient | null): Promise<boolean> {
  const sb = client ?? getSupabaseClient();
  if (!sb || !isOnline()) {
    await refreshSyncCounters();
    return false;
  }

  emitStatus({ state: 'syncing' });
  try {
    await processSyncQueue(sb);

    const [cloudCollections, cloudBookmarks, cloudTags, cloudAssets, cloudSettings] =
      await Promise.all([
        listCollections(sb),
        listBookmarks(undefined, sb),
        listTags(sb),
        listAssets(sb),
        fetchWorkspaceSettingsFromCloud(sb),
      ]);

    const pendingItems = await db.syncQueue.toArray();
    const pendingBookmarkIds = new Set(
      pendingItems.filter((i) => i.entityType === 'bookmark').map((i) => i.entityId)
    );
    const pendingCollectionIds = new Set(
      pendingItems.filter((i) => i.entityType === 'collection').map((i) => i.entityId)
    );

    const cloudBookmarkIds = new Set(cloudBookmarks.map((b) => b.id));
    const cloudCollectionIds = new Set(cloudCollections.map((c) => c.id));
    const cloudAssetIds = new Set(cloudAssets.map((a) => a.id));

    await db.transaction(
      'rw',
      [db.collections, db.bookmarks, db.tags, db.assets, db.settings],
      async () => {
        if (cloudCollections.length > 0) {
          await db.collections.bulkPut(cloudCollections);
        }
        // Remove stale cloud UUID collections that were deleted elsewhere
        const localCols = await db.collections.toArray();
        const staleColIds = localCols
          .filter(
            (c) =>
              isUuid(c.id) &&
              !cloudCollectionIds.has(c.id) &&
              !pendingCollectionIds.has(c.id)
          )
          .map((c) => c.id);
        if (staleColIds.length > 0) {
          await db.collections.bulkDelete(staleColIds);
        }

        if (cloudBookmarks.length > 0) {
          await db.bookmarks.bulkPut(cloudBookmarks);
        }
        const localBms = await db.bookmarks.toArray();
        const staleBmIds = localBms
          .filter(
            (b) =>
              isUuid(b.id) &&
              !cloudBookmarkIds.has(b.id) &&
              !pendingBookmarkIds.has(b.id)
          )
          .map((b) => b.id);
        if (staleBmIds.length > 0) {
          await db.bookmarks.bulkDelete(staleBmIds);
        }

        await upsertTagsIntoCache(cloudTags);

        if (cloudAssets.length > 0) {
          await db.assets.bulkPut(cloudAssets);
        }
        const localAssets = await db.assets.toArray();
        const staleAssetIds = localAssets
          .filter((a) => isUuid(a.id) && !cloudAssetIds.has(a.id))
          .map((a) => a.id);
        if (staleAssetIds.length > 0) {
          await db.assets.bulkDelete(staleAssetIds);
        }

        if (cloudSettings) {
          await db.settings.put(cloudSettings);
        }
      }
    );

    markSyncSuccess();
    await refreshSyncCounters();
    return true;
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Cloud sync failed.';
    markSyncError(message);
    return false;
  }
}

