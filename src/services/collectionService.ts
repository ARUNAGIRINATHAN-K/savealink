import { SupabaseClient } from '@supabase/supabase-js';
import { listBookmarks, upsertBookmarkWithTags } from '../repositories/bookmarkRepository';
import {
  deleteCollectionRecord,
  listCollections,
  upsertCollection,
  upsertCollectionsBatch,
} from '../repositories/collectionRepository';
import { requireSupabaseClient } from '../repositories/repositoryUtils';
import { Collection } from '../types';
import { generateUuid } from '../utils/format';
import { isSafeHttpUrl } from '../utils/url';
import { sanitizeTextInput } from '../utils/validation';
import { markSyncSuccess } from './syncService';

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

  const sb = requireSupabaseClient(client);
  const existing = await listCollections(sb);
  const now = Date.now();
  const col: Collection = {
    id: generateUuid(),
    name,
    description: sanitizeTextInput(input.description ?? '', 1000),
    coverImage:
      input.coverImage && isSafeHttpUrl(input.coverImage) ? input.coverImage.trim() : '',
    coverImagePath: input.coverImagePath ?? '',
    color: input.color ?? '#4F46E5',
    sortOrder: existing.length,
    isDefault: false,
    createdAt: now,
    updatedAt: now,
  };

  const saved = await upsertCollection(col, sb);
  markSyncSuccess();
  return saved;
}

export async function updateCollection(
  id: string,
  patch: Partial<
    Pick<Collection, 'name' | 'description' | 'coverImage' | 'coverImagePath' | 'color' | 'sortOrder'>
  >,
  client?: SupabaseClient | null
): Promise<Collection> {
  const sb = requireSupabaseClient(client);
  const all = await listCollections(sb);
  const existing = all.find((c) => c.id === id);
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

  const saved = await upsertCollection(updated, sb);
  markSyncSuccess();
  return saved;
}

export async function reorderCollections(
  orderedIds: string[],
  client?: SupabaseClient | null
): Promise<Collection[]> {
  const sb = requireSupabaseClient(client);
  const all = await listCollections(sb);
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

  let nextOrder = updatedList.length;
  for (const col of byId.values()) {
    updatedList.push({ ...col, sortOrder: nextOrder++, updatedAt: now });
  }

  const saved = await upsertCollectionsBatch(updatedList, sb);
  markSyncSuccess();
  return saved;
}

export async function deleteCollection(
  id: string,
  strategyOrTarget: 'move-to-unorganized' | 'trash-bookmarks' | string | null = 'move-to-unorganized',
  client?: SupabaseClient | null
): Promise<void> {
  const sb = requireSupabaseClient(client);

  if (strategyOrTarget === 'trash-bookmarks') {
    const allBookmarks = await listBookmarks(undefined, sb);
    const affected = allBookmarks.filter((b) => b.collectionId === id);
    const now = Date.now();
    for (const bm of affected) {
      await upsertBookmarkWithTags(
        {
          ...bm,
          collectionId: null,
          deletedAt: bm.deletedAt ?? now,
          updatedAt: now,
        },
        sb
      );
    }
  } else if (strategyOrTarget !== null && strategyOrTarget !== 'move-to-unorganized') {
    const allBookmarks = await listBookmarks(undefined, sb);
    const affected = allBookmarks.filter((b) => b.collectionId === id);
    const now = Date.now();
    for (const bm of affected) {
      await upsertBookmarkWithTags(
        {
          ...bm,
          collectionId: strategyOrTarget,
          updatedAt: now,
        },
        sb
      );
    }
  }

  await deleteCollectionRecord(id, sb);
  markSyncSuccess();
}
