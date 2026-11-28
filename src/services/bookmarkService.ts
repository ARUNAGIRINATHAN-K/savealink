import { SupabaseClient } from '@supabase/supabase-js';
import {
  deleteBookmarkRecord,
  deleteBookmarksBatch,
  getBookmarkById,
  listBookmarks,
  searchBookmarksCloud,
  upsertBookmarkWithTags,
} from '../repositories/bookmarkRepository';
import { requireSupabaseClient } from '../repositories/repositoryUtils';
import {
  Bookmark,
  ContentCategory,
  DuplicateMatch,
  FilterCriteria,
  ItemKind,
} from '../types';
import { generateUuid } from '../utils/format';
import { extractDomain, isSafeHttpUrl, validateAndNormalizeUrl } from '../utils/url';
import { sanitizeTextInput } from '../utils/validation';
import { deleteAssetCompletely } from './assetService';
import { markSyncSuccess } from './syncService';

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

function cleanTagList(tags: string[]): string[] {
  return Array.from(
    new Set(tags.map((t) => t.trim().replace(/^#+/, '').toLowerCase()).filter(Boolean))
  );
}

export async function findDuplicateBookmark(
  rawUrl: string,
  excludeId?: string,
  client?: SupabaseClient | null
): Promise<DuplicateMatch | null> {
  const check = validateAndNormalizeUrl(rawUrl);
  if (!check.valid) return null;

  const sb = requireSupabaseClient(client);
  const all = await listBookmarks(undefined, sb);
  for (const item of all) {
    if (item.deletedAt !== null || item.id === excludeId) continue;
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
  const sb = requireSupabaseClient(client);
  return searchBookmarksCloud(criteria, sb);
}

export async function createBookmark(
  input: CreateBookmarkInput,
  client?: SupabaseClient | null
): Promise<Bookmark> {
  const sb = requireSupabaseClient(client);
  const isInternalImage =
    input.url.startsWith('savealink-image://') || input.url.startsWith('/src/assets/');
  let finalUrl = input.url;
  let normalizedUrl = input.url.toLowerCase();
  let domain = extractDomain(input.url);

  if (!isInternalImage) {
    const check = validateAndNormalizeUrl(input.url);
    if (!check.valid) {
      throw new Error(check.error ?? 'Invalid URL.');
    }
    finalUrl = check.sanitizedUrl;
    normalizedUrl = check.normalizedUrl;
    domain = extractDomain(finalUrl);
  }

  const title = sanitizeTextInput(input.title, 240) || domain || 'Untitled';
  const now = Date.now();
  const cleanTags = cleanTagList(input.tags ?? []);

  const bookmark: Bookmark = {
    id: generateUuid(),
    title,
    url: finalUrl,
    normalizedUrl,
    domain: isInternalImage ? 'local-library' : domain,
    description: sanitizeTextInput(input.description ?? '', 2000),
    thumbnailUrl:
      input.thumbnailUrl && isSafeHttpUrl(input.thumbnailUrl) ? input.thumbnailUrl.trim() : '',
    faviconUrl: input.faviconUrl && isSafeHttpUrl(input.faviconUrl) ? input.faviconUrl.trim() : '',
    category: input.category ?? (input.kind === 'image' ? 'image' : 'website'),
    kind: input.kind ?? 'link',
    collectionId: input.collectionId ?? null,
    tags: cleanTags,
    notes: sanitizeTextInput(input.notes ?? '', 8000),
    isFavorite: Boolean(input.isFavorite),
    imageId: input.imageId ?? null,
    sourceInfo: input.sourceInfo ? sanitizeTextInput(input.sourceInfo, 240) : undefined,
    createdAt: now,
    updatedAt: now,
    deletedAt: null,
  };

  const saved = await upsertBookmarkWithTags(bookmark, sb);
  markSyncSuccess();
  return saved;
}

export async function updateBookmark(
  id: string,
  patch: UpdateBookmarkInput,
  client?: SupabaseClient | null
): Promise<Bookmark> {
  const sb = requireSupabaseClient(client);
  const existing = await getBookmarkById(id, sb);
  if (!existing) {
    throw new Error('Bookmark not found.');
  }

  let nextUrl = existing.url;
  let nextNormalized = existing.normalizedUrl;
  let nextDomain = existing.domain;

  if (patch.url !== undefined && patch.url !== existing.url) {
    const isInternalImage =
      patch.url.startsWith('savealink-image://') || patch.url.startsWith('/src/assets/');
    if (!isInternalImage) {
      const check = validateAndNormalizeUrl(patch.url);
      if (!check.valid) throw new Error(check.error ?? 'Invalid URL.');
      nextUrl = check.sanitizedUrl;
      nextNormalized = check.normalizedUrl;
      nextDomain = extractDomain(nextUrl);
    } else {
      nextUrl = patch.url;
      nextNormalized = patch.url.toLowerCase();
      nextDomain = 'local-library';
    }
  }

  const nextTags = patch.tags !== undefined ? cleanTagList(patch.tags) : existing.tags;

  const updated: Bookmark = {
    ...existing,
    title:
      patch.title !== undefined
        ? sanitizeTextInput(patch.title, 240) || existing.title
        : existing.title,
    url: nextUrl,
    normalizedUrl: nextNormalized,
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

  const saved = await upsertBookmarkWithTags(updated, sb);
  markSyncSuccess();
  return saved;
}

export async function toggleFavorite(
  id: string,
  client?: SupabaseClient | null
): Promise<Bookmark> {
  const sb = requireSupabaseClient(client);
  const existing = await getBookmarkById(id, sb);
  if (!existing) throw new Error('Bookmark not found.');
  const updated: Bookmark = {
    ...existing,
    isFavorite: !existing.isFavorite,
    updatedAt: Date.now(),
  };
  const saved = await upsertBookmarkWithTags(updated, sb);
  markSyncSuccess();
  return saved;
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
): Promise<Bookmark> {
  const sb = requireSupabaseClient(client);
  const existing = await getBookmarkById(id, sb);
  if (!existing) throw new Error('Bookmark not found.');
  const now = Date.now();
  const updated: Bookmark = {
    ...existing,
    deletedAt: now,
    updatedAt: now,
  };
  const saved = await upsertBookmarkWithTags(updated, sb);
  markSyncSuccess();
  return saved;
}

export async function restoreBookmark(
  id: string,
  client?: SupabaseClient | null
): Promise<Bookmark> {
  const sb = requireSupabaseClient(client);
  const existing = await getBookmarkById(id, sb);
  if (!existing) throw new Error('Bookmark not found.');
  const updated: Bookmark = {
    ...existing,
    deletedAt: null,
    updatedAt: Date.now(),
  };
  const saved = await upsertBookmarkWithTags(updated, sb);
  markSyncSuccess();
  return saved;
}

export async function permanentlyDeleteBookmark(
  id: string,
  client?: SupabaseClient | null
): Promise<void> {
  const sb = requireSupabaseClient(client);
  const existing = await getBookmarkById(id, sb);

  if (existing?.imageId) {
    try {
      await deleteAssetCompletely(existing.imageId, sb);
    } catch {
      // Best-effort asset cleanup
    }
  }

  await deleteBookmarkRecord(id, sb);
  markSyncSuccess();
}

export async function emptyTrash(client?: SupabaseClient | null): Promise<number> {
  const sb = requireSupabaseClient(client);
  const all = await listBookmarks(undefined, sb);
  const trashed = all.filter((b) => b.deletedAt !== null);

  for (const item of trashed) {
    if (item.imageId) {
      try {
        await deleteAssetCompletely(item.imageId, sb);
      } catch {
        // Best-effort cleanup
      }
    }
  }

  const ids = trashed.map((b) => b.id);
  if (ids.length > 0) {
    await deleteBookmarksBatch(ids, sb);
  }
  markSyncSuccess();
  return ids.length;
}
