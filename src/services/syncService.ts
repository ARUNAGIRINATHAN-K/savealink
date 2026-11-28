import { SupabaseClient } from '@supabase/supabase-js';
import { listAssets } from '../repositories/assetRepository';
import { listBookmarks } from '../repositories/bookmarkRepository';
import { listCollections } from '../repositories/collectionRepository';
import { formatSupabaseError, toEpochMs, toIsoString } from '../repositories/repositoryUtils';
import { listTags } from '../repositories/tagRepository';
import {
  AppSettings,
  AssetRecord,
  Bookmark,
  Collection,
  SyncStatusSnapshot,
  TagRecord,
} from '../types';
import { isSupabaseConfigured } from '../utils/env';
import { getSupabaseClient } from '../utils/supabase';

type SyncListener = (snapshot: SyncStatusSnapshot) => void;

const listeners = new Set<SyncListener>();
let currentSnapshot: SyncStatusSnapshot = {
  state: isSupabaseConfigured() ? (isOnline() ? 'live' : 'offline') : 'unconfigured',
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

export function refreshConnectionStatus(): SyncStatusSnapshot {
  if (!isSupabaseConfigured()) {
    emitStatus({ state: 'unconfigured', lastError: null });
  } else if (!isOnline()) {
    emitStatus({ state: 'offline' });
  } else if (currentSnapshot.state === 'offline' || currentSnapshot.state === 'unconfigured') {
    emitStatus({ state: 'live', lastError: null });
  }
  return currentSnapshot;
}

export function markSyncStart(): void {
  if (!isSupabaseConfigured()) {
    emitStatus({ state: 'unconfigured' });
    return;
  }
  emitStatus({ state: isOnline() ? 'syncing' : 'offline' });
}

export function markSyncSuccess(): void {
  emitStatus({
    state: isSupabaseConfigured() ? (isOnline() ? 'live' : 'offline') : 'unconfigured',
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
  if (!sb) {
    throw new Error('Supabase is not configured.');
  }
  if (!isOnline()) {
    throw new Error('You are currently offline.');
  }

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
    throw formatSupabaseError(error, 'Failed to save workspace settings to cloud.');
  }
  markSyncSuccess();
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

export interface CloudLibrarySnapshot {
  collections: Collection[];
  bookmarks: Bookmark[];
  tags: TagRecord[];
  assets: AssetRecord[];
  settings: AppSettings | null;
}

export async function fetchCloudSnapshot(
  client?: SupabaseClient | null
): Promise<CloudLibrarySnapshot> {
  const sb = client ?? getSupabaseClient();
  if (!sb) {
    emitStatus({ state: 'unconfigured', lastError: 'Supabase environment variables are missing.' });
    throw new Error('Supabase is not configured.');
  }
  if (!isOnline()) {
    emitStatus({ state: 'offline' });
    throw new Error('You are offline. Connect to the internet to load Savealink.');
  }

  emitStatus({ state: 'syncing' });
  try {
    const [collections, bookmarks, tags, assets, settings] = await Promise.all([
      listCollections(sb),
      listBookmarks(undefined, sb),
      listTags(sb),
      listAssets(sb),
      fetchWorkspaceSettingsFromCloud(sb),
    ]);

    markSyncSuccess();
    return { collections, bookmarks, tags, assets, settings };
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Failed to load cloud library.';
    markSyncError(message);
    throw err;
  }
}
