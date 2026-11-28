import { SupabaseClient } from '@supabase/supabase-js';
import { db } from '../database/db';
import {
  deleteBookmarkRecord,
  deleteBookmarksBatch,
  searchBookmarksCloud,
  upsertBookmarkWithTags,
} from '../repositories/bookmarkRepository';
import {
  Bookmark,
  BookmarkTag,
  ContentCategory,
  DuplicateMatch,
  FilterCriteria,
  ItemKind,
  TagRecord,
} from '../types';
import { generateId, generateUuid, isUuid } from '../utils/format';
import { filterAndSortBookmarks } from '../utils/search';
import { getSupabaseClient } from '../utils/supabase';
import { extractDomain, isSafeHttpUrl, validateAndNormalizeUrl } from '../utils/url';
import { sanitizeTextInput } from '../utils/validation';
import { deleteAssetCompletely } from './assetService';
import { enqueueSyncMutation, isOnline, markSyncSuccess } from './syncService';

export {
  createCollection,
  deleteCollection,
  reorderCollections,
  updateCollection,
} from './collectionService';

export interface CreateBookmarkInput {
  url: string;
  title: string;
  description?: string;
  thumbnailUrl?: string;
  faviconUrl?: string;
  category?: ContentCategory;
  kind?: ItemKind;
  collectionId?: string | null;
  tags?: string[];
  notes?: string;
  isFavorite?: boolean;
  imageId?: string | null;
  sourceInfo?: string;
}

export interface UpdateBookmarkInput {
  title?: string;
  url?: string;
  description?: string;
  thumbnailUrl?: string;
  faviconUrl?: string;
  category?: ContentCategory;
  kind?: ItemKind;
  collectionId?: string | null;
  tags?: string[];
  notes?: string;
  isFavorite?: boolean;
  imageId?: string | null;
}

async function syncLocalBookmarkTags(bookmarkId: string, tags: string[]): Promise<void> {
  await db.bookmarkTags.where('bookmarkId').equals(bookmarkId).delete();
  const cleanTags = Array.from(
    new Set(tags.map((t) => t.trim().replace(/^#+/, '').toLowerCase()).filter(Boolean))
  );

  const now = Date.now();
  const tagRecords: TagRecord[] = [];
  const joins: BookmarkTag[] = [];

  for (const name of cleanTags) {
    let existing = await db.tags.where('name').equals(name).first();
    if (!existing) {
      existing = {
        id: generateId('tag'),
        name,
        createdAt: now,
      };
      tagRecords.push(existing);
    }
    joins.push({
      id: `${bookmarkId}__${existing.id}`,
      bookmarkId,
      tagId: existing.id,
    });
  }

  if (tagRecords.length > 0) {
    await db.tags.bulkPut(tagRecords);
  }
  if (joins.length > 0) {
    await db.bookmarkTags.bulkPut(joins);
  }
}

async function persistBookmarkCloudOrQueue(
  bookmark: Bookmark,
  client?: SupabaseClient | null
): Promise<Bookmark> {
  const sb = client ?? getSupabaseClient();
  if (sb && isOnline() && isUuid(bookmark.id)) {
    try {
      const saved = await upsertBookmarkWithTags(bookmark, sb);
      await db.bookmarks.put(saved);
      markSyncSuccess();
      return saved;
    } catch (err) {
      await enqueueSyncMutation({
        entityType: 'bookmark',
        entityId: bookmark.id,
        operation: 'upsert',
        payload: bookmark,
        lastError: err instanceof Error ? err.message : undefined,
      });
    }
  } else if (sb && isUuid(bookmark.id)) {
    await enqueueSyncMutation({
      entityType: 'bookmark',
      entityId: bookmark.id,
      operation: 'upsert',
      payload: bookmark,
    });
  }
  return bookmark;
}

export async function findDuplicateBookmark(
  rawUrl: string,
  excludeId?: string
): Promise<DuplicateMatch | null> {
  const check = validateAndNormalizeUrl(rawUrl);
  if (!check.valid) return null;

  const all = await db.bookmarks
    .filter((b) => b.deletedAt === null && b.id !== excludeId)
    .toArray();

  for (const item of all) {
    if (item.url === check.sanitizedUrl) {
      return { existing: item, matchType: 'exact-url' };
    }
    if (item.normalizedUrl === check.normalizedUrl) {
      return { existing: item, matchType: 'normalized-url' };
    }
  }
  return null;
}

export async function searchBookmarks(
  criteria: FilterCriteria,
  client?: SupabaseClient | null
): Promise<Bookmark[]> {
  const sb = client ?? getSupabaseClient();
  if (sb && isOnline()) {
    try {
      return await searchBookmarksCloud(criteria, sb);
    } catch {
      // Fall back to local Dexie cache
    }
  }
  const [allBookmarks, allCollections] = await Promise.all([
    db.bookmarks.toArray(),
    db.collections.toArray(),
  ]);
  return filterAndSortBookmarks(allBookmarks, allCollections, criteria);
}

export async function createBookmark(
  input: CreateBookmarkInput,
  client?: SupabaseClient | null
): Promise<Bookmark> {
  const isInternalImage =
    input.url.startsWith('savealink-image://') || input.url.startsWith('/src/assets/');
  let finalUrl = input.url;
  let normalizedUrl = input.url.toLowerCase();
  let domain = extractDomain(input.url);

  if (!isInternalImage) {
    const validated = validateAndNormalizeUrl(input.url);
    if (!validated.valid) {
      throw new Error(validated.error ?? 'Invalid URL');
    }
    finalUrl = validated.sanitizedUrl;
    normalizedUrl = validated.normalizedUrl;
    domain = validated.domain;
  }

  const now = Date.now();
  const cleanTags = Array.from(
    new Set((input.tags ?? []).map((t) => t.trim().replace(/^#+/, '').toLowerCase()).filter(Boolean))
  );

  const bookmark: Bookmark = {
    id: generateUuid(),
    title: sanitizeTextInput(input.title, 400) || domain || 'Untitled Bookmark',
    url: finalUrl,
    normalizedUrl,
    domain,
    description: sanitizeTextInput(input.description ?? '', 2000),
    thumbnailUrl:
      input.thumbnailUrl && isSafeHttpUrl(input.thumbnailUrl) ? input.thumbnailUrl.trim() : '',
    faviconUrl:
      input.faviconUrl && isSafeHttpUrl(input.faviconUrl) ? input.faviconUrl.trim() : '',
    category: input.category ?? (input.kind === 'image' ? 'image' : 'website'),
    kind: input.kind ?? 'link',
    collectionId: input.collectionId ?? null,
    tags: cleanTags,
    notes: sanitizeTextInput(input.notes ?? '', 8000),
    isFavorite: Boolean(input.isFavorite),
    imageId: input.imageId ?? null,
    sourceInfo: input.sourceInfo,
    createdAt: now,
    updatedAt: now,
    deletedAt: null,
  };

  await db.transaction('rw', [db.bookmarks, db.tags, db.bookmarkTags], async () => {
    await db.bookmarks.add(bookmark);
    await syncLocalBookmarkTags(bookmark.id, cleanTags);
  });

  return persistBookmarkCloudOrQueue(bookmark, client);
}

export async function updateBookmark(
  id: string,
  patch: UpdateBookmarkInput,
  client?: SupabaseClient | null
): Promise<Bookmark> {
  const existing = await db.bookmarks.get(id);
  if (!existing) {
    throw new Error('Bookmark not found.');
  }

  let nextUrl = existing.url;
  let nextNormalizedUrl = existing.normalizedUrl;
  let nextDomain = existing.domain;

  if (patch.url !== undefined && patch.url !== existing.url) {
    const isInternal =
      patch.url.startsWith('savealink-image://') || patch.url.startsWith('/src/assets/');
    if (!isInternal) {
      const validated = validateAndNormalizeUrl(patch.url);
      if (!validated.valid) {
        throw new Error(validated.error ?? 'Invalid URL');
      }
      nextUrl = validated.sanitizedUrl;
      nextNormalizedUrl = validated.normalizedUrl;
      nextDomain = validated.domain;
    } else {
      nextUrl = patch.url;
      nextNormalizedUrl = patch.url.toLowerCase();
      nextDomain = extractDomain(patch.url);
    }
  }

  const nextTags =
    patch.tags !== undefined
      ? Array.from(
          new Set(patch.tags.map((t) => t.trim().replace(/^#+/, '').toLowerCase()).filter(Boolean))
        )
      : existing.tags;

  const updated: Bookmark = {
    ...existing,
    title:
      patch.title !== undefined
        ? sanitizeTextInput(patch.title, 400) || nextDomain || existing.title
        : existing.title,
    url: nextUrl,
    normalizedUrl: nextNormalizedUrl,
    domain: nextDomain,
    description:
      patch.description !== undefined
        ? sanitizeTextInput(patch.description, 2000)
        : existing.description,
    thumbnailUrl:
      patch.thumbnailUrl !== undefined
        ? patch.thumbnailUrl && isSafeHttpUrl(patch.thumbnailUrl)
          ? patch.thumbnailUrl.trim()
          : ''
        : existing.thumbnailUrl,
    faviconUrl:
      patch.faviconUrl !== undefined
        ? patch.faviconUrl && isSafeHttpUrl(patch.faviconUrl)
          ? patch.faviconUrl.trim()
          : ''
        : existing.faviconUrl,
    category: patch.category ?? existing.category,
    kind: patch.kind ?? existing.kind,
    collectionId: patch.collectionId !== undefined ? patch.collectionId : existing.collectionId,
    tags: nextTags,
    notes: patch.notes !== undefined ? sanitizeTextInput(patch.notes, 8000) : existing.notes,
    isFavorite: patch.isFavorite !== undefined ? patch.isFavorite : existing.isFavorite,
    imageId: patch.imageId !== undefined ? patch.imageId : existing.imageId,
    updatedAt: Date.now(),
  };

  await db.transaction('rw', [db.bookmarks, db.tags, db.bookmarkTags], async () => {
    await db.bookmarks.put(updated);
    if (patch.tags !== undefined) {
      await syncLocalBookmarkTags(id, nextTags);
    }
  });

  return persistBookmarkCloudOrQueue(updated, client);
}

export async function toggleFavorite(
  id: string,
  client?: SupabaseClient | null
): Promise<Bookmark> {
  const existing = await db.bookmarks.get(id);
  if (!existing) throw new Error('Bookmark not found.');
  const updated: Bookmark = {
    ...existing,
    isFavorite: !existing.isFavorite,
    updatedAt: Date.now(),
  };
  await db.bookmarks.put(updated);
  return persistBookmarkCloudOrQueue(updated, client);
}

export async function moveBookmarkToCollection(
  id: string,
  collectionId: string | null,
  client?: SupabaseClient | null
): Promise<Bookmark> {
  return updateBookmark(id, { collectionId }, client);
}

export async function softDeleteBookmark(
  id: string,
  client?: SupabaseClient | null
): Promise<void> {
  const existing = await db.bookmarks.get(id);
  if (!existing) return;
  const now = Date.now();
  const updated: Bookmark = {
    ...existing,
    deletedAt: now,
    updatedAt: now,
  };
  await db.bookmarks.put(updated);
  await persistBookmarkCloudOrQueue(updated, client);
}

export async function restoreBookmark(
  id: string,
  client?: SupabaseClient | null
): Promise<void> {
  const existing = await db.bookmarks.get(id);
  if (!existing) return;
  const updated: Bookmark = {
    ...existing,
    deletedAt: null,
    updatedAt: Date.now(),
  };
  await db.bookmarks.put(updated);
  await persistBookmarkCloudOrQueue(updated, client);
}

export async function permanentlyDeleteBookmark(
  id: string,
  client?: SupabaseClient | null
): Promise<void> {
  const existing = await db.bookmarks.get(id);
  await db.transaction('rw', [db.bookmarks, db.bookmarkTags], async () => {
    await db.bookmarks.delete(id);
    await db.bookmarkTags.where('bookmarkId').equals(id).delete();
  });

  if (existing?.imageId) {
    await deleteAssetCompletely(existing.imageId, client);
  }

  const sb = client ?? getSupabaseClient();
  if (sb && isOnline() && isUuid(id)) {
    try {
      await deleteBookmarkRecord(id, sb);
      markSyncSuccess();
    } catch (err) {
      await enqueueSyncMutation({
        entityType: 'bookmark',
        entityId: id,
        operation: 'delete',
        payload: { id },
        lastError: err instanceof Error ? err.message : undefined,
      });
    }
  } else if (sb && isUuid(id)) {
    await enqueueSyncMutation({
      entityType: 'bookmark',
      entityId: id,
      operation: 'delete',
      payload: { id },
    });
  }
}

export async function emptyTrash(client?: SupabaseClient | null): Promise<number> {
  const trashed = await db.bookmarks.filter((b) => b.deletedAt !== null).toArray();
  const ids = trashed.map((b) => b.id);
  const imageIds = trashed.map((b) => b.imageId).filter((id): id is string => Boolean(id));

  await db.transaction('rw', [db.bookmarks, db.bookmarkTags], async () => {
    await db.bookmarks.bulkDelete(ids);
    for (const id of ids) {
      await db.bookmarkTags.where('bookmarkId').equals(id).delete();
    }
  });

  for (const imageId of imageIds) {
    await deleteAssetCompletely(imageId, client);
  }

  const cloudIds = ids.filter((id) => isUuid(id));
  const sb = client ?? getSupabaseClient();
  if (sb && isOnline() && cloudIds.length > 0) {
    try {
      await deleteBookmarksBatch(cloudIds, sb);
      markSyncSuccess();
    } catch {
      for (const id of cloudIds) {
        await enqueueSyncMutation({
          entityType: 'bookmark',
          entityId: id,
          operation: 'delete',
          payload: { id },
        });
      }
    }
  } else if (sb && cloudIds.length > 0) {
    for (const id of cloudIds) {
      await enqueueSyncMutation({
        entityType: 'bookmark',
        entityId: id,
        operation: 'delete',
        payload: { id },
      });
    }
  }

  return ids.length;
}
