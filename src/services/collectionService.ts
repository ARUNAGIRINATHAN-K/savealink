import { SupabaseClient } from '@supabase/supabase-js';
import { db } from '../database/db';
import {
  deleteCollectionRecord,
  upsertCollection,
  upsertCollectionsBatch,
} from '../repositories/collectionRepository';
import { upsertBookmarkWithTags } from '../repositories/bookmarkRepository';
import { Collection } from '../types';
import { generateUuid, isUuid } from '../utils/format';
import { getSupabaseClient } from '../utils/supabase';
import { isSafeHttpUrl } from '../utils/url';
import { sanitizeTextInput } from '../utils/validation';
import { enqueueSyncMutation, isOnline, markSyncSuccess } from './syncService';

export async function createCollection(
  input: {
    name: string;
    description?: string;
    coverImage?: string;
    coverImagePath?: string;
    color?: string;
  },
  client?: SupabaseClient | null
): Promise<Collection> {
  const name = sanitizeTextInput(input.name, 120);
  if (!name) {
    throw new Error('Collection name is required.');
  }

  const existingCount = await db.collections.count();
  const now = Date.now();
  const col: Collection = {
    id: generateUuid(),
    name,
    description: sanitizeTextInput(input.description ?? '', 1000),
    coverImage:
      input.coverImage && isSafeHttpUrl(input.coverImage) ? input.coverImage.trim() : '',
    coverImagePath: input.coverImagePath ?? '',
    color: input.color ?? '#4F46E5',
    sortOrder: existingCount,
    isDefault: false,
    createdAt: now,
    updatedAt: now,
  };

  await db.collections.add(col);

  const sb = client ?? getSupabaseClient();
  if (sb && isOnline()) {
    try {
      const saved = await upsertCollection(col, sb);
      await db.collections.put(saved);
      markSyncSuccess();
      return saved;
    } catch (err) {
      await enqueueSyncMutation({
        entityType: 'collection',
        entityId: col.id,
        operation: 'upsert',
        payload: col,
        lastError: err instanceof Error ? err.message : undefined,
      });
    }
  } else if (sb) {
    await enqueueSyncMutation({
      entityType: 'collection',
      entityId: col.id,
      operation: 'upsert',
      payload: col,
    });
  }

  return col;
}

export async function updateCollection(
  id: string,
  patch: Partial<Pick<Collection, 'name' | 'description' | 'coverImage' | 'coverImagePath' | 'color' | 'sortOrder'>>,
  client?: SupabaseClient | null
): Promise<Collection> {
  const existing = await db.collections.get(id);
  if (!existing) throw new Error('Collection not found.');

  const nextName =
    patch.name !== undefined ? sanitizeTextInput(patch.name, 120) || existing.name : existing.name;

  const updated: Collection = {
    ...existing,
    name: nextName,
    description:
      patch.description !== undefined
        ? sanitizeTextInput(patch.description, 1000)
        : existing.description,
    coverImage:
      patch.coverImage !== undefined
        ? patch.coverImage && isSafeHttpUrl(patch.coverImage)
          ? patch.coverImage.trim()
          : ''
        : existing.coverImage,
    coverImagePath:
      patch.coverImagePath !== undefined ? patch.coverImagePath : existing.coverImagePath ?? '',
    color: patch.color ?? existing.color,
    sortOrder: patch.sortOrder ?? existing.sortOrder ?? 0,
    updatedAt: Date.now(),
  };

  await db.collections.put(updated);

  const sb = client ?? getSupabaseClient();
  if (sb && isOnline() && isUuid(updated.id)) {
    try {
      const saved = await upsertCollection(updated, sb);
      await db.collections.put(saved);
      markSyncSuccess();
      return saved;
    } catch (err) {
      await enqueueSyncMutation({
        entityType: 'collection',
        entityId: updated.id,
        operation: 'upsert',
        payload: updated,
        lastError: err instanceof Error ? err.message : undefined,
      });
    }
  } else if (sb && isUuid(updated.id)) {
    await enqueueSyncMutation({
      entityType: 'collection',
      entityId: updated.id,
      operation: 'upsert',
      payload: updated,
    });
  }

  return updated;
}

export async function reorderCollections(
  orderedIds: string[],
  client?: SupabaseClient | null
): Promise<Collection[]> {
  const all = await db.collections.toArray();
  const byId = new Map(all.map((c) => [c.id, c]));
  const now = Date.now();
  const updatedList: Collection[] = [];

  orderedIds.forEach((id, idx) => {
    const col = byId.get(id);
    if (col) {
      updatedList.push({ ...col, sortOrder: idx, updatedAt: now });
      byId.delete(id);
    }
  });

  // Append any remaining collections not in orderedIds
  let nextOrder = updatedList.length;
  for (const col of byId.values()) {
    updatedList.push({ ...col, sortOrder: nextOrder++, updatedAt: now });
  }

  await db.collections.bulkPut(updatedList);

  const sb = client ?? getSupabaseClient();
  const cloudCols = updatedList.filter((c) => isUuid(c.id));
  if (sb && isOnline() && cloudCols.length > 0) {
    try {
      await upsertCollectionsBatch(cloudCols, sb);
      markSyncSuccess();
    } catch {
      for (const col of cloudCols) {
        await enqueueSyncMutation({
          entityType: 'collection',
          entityId: col.id,
          operation: 'upsert',
          payload: col,
        });
      }
    }
  }

  return updatedList;
}

export async function deleteCollection(
  id: string,
  strategy: 'move-to-unorganized' | 'trash-bookmarks',
  client?: SupabaseClient | null
): Promise<void> {
  const affected = await db.bookmarks.where('collectionId').equals(id).toArray();
  const now = Date.now();
  const updatedBookmarks = affected.map((bm) =>
    strategy === 'trash-bookmarks'
      ? { ...bm, collectionId: null, deletedAt: bm.deletedAt ?? now, updatedAt: now }
      : { ...bm, collectionId: null, updatedAt: now }
  );

  await db.transaction('rw', [db.collections, db.bookmarks], async () => {
    if (updatedBookmarks.length > 0) {
      await db.bookmarks.bulkPut(updatedBookmarks);
    }
    await db.collections.delete(id);
  });

  const sb = client ?? getSupabaseClient();
  if (sb && isOnline() && isUuid(id)) {
    try {
      for (const bm of updatedBookmarks) {
        if (isUuid(bm.id)) {
          await upsertBookmarkWithTags(bm, sb);
        }
      }
      await deleteCollectionRecord(id, sb);
      markSyncSuccess();
    } catch (err) {
      for (const bm of updatedBookmarks) {
        if (isUuid(bm.id)) {
          await enqueueSyncMutation({
            entityType: 'bookmark',
            entityId: bm.id,
            operation: 'upsert',
            payload: bm,
          });
        }
      }
      await enqueueSyncMutation({
        entityType: 'collection',
        entityId: id,
        operation: 'delete',
        payload: { id },
        lastError: err instanceof Error ? err.message : undefined,
      });
    }
  } else if (sb && isUuid(id)) {
    await enqueueSyncMutation({
      entityType: 'collection',
      entityId: id,
      operation: 'delete',
      payload: { id },
    });
  }
}

