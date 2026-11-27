import { db } from '../database/db';
import {
  Bookmark,
  BookmarkTag,
  Collection,
  ContentCategory,
  DuplicateMatch,
  ItemKind,
  TagRecord,
} from '../types';
import { generateId } from '../utils/format';
import { extractDomain, isSafeHttpUrl, validateAndNormalizeUrl } from '../utils/url';
import { sanitizeTextInput } from '../utils/validation';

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
}

async function syncBookmarkTags(bookmarkId: string, tags: string[]): Promise<void> {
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

export async function findDuplicateBookmark(
  rawUrl: string,
  excludeId?: string
): Promise<DuplicateMatch | null> {
  const check = validateAndNormalizeUrl(rawUrl);
  if (!check.valid) return null;

  const all = await db.bookmarks.filter((b) => b.deletedAt === null && b.id !== excludeId).toArray();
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

export async function createBookmark(input: CreateBookmarkInput): Promise<Bookmark> {
  const isInternalImage = input.url.startsWith('savealink-image://') || input.url.startsWith('/src/assets/');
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
    id: generateId('bm'),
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
    await syncBookmarkTags(bookmark.id, cleanTags);
  });

  return bookmark;
}

export async function updateBookmark(id: string, patch: UpdateBookmarkInput): Promise<Bookmark> {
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
    updatedAt: Date.now(),
  };

  await db.transaction('rw', [db.bookmarks, db.tags, db.bookmarkTags], async () => {
    await db.bookmarks.put(updated);
    if (patch.tags !== undefined) {
      await syncBookmarkTags(id, nextTags);
    }
  });

  return updated;
}

export async function toggleFavorite(id: string): Promise<Bookmark> {
  const existing = await db.bookmarks.get(id);
  if (!existing) throw new Error('Bookmark not found.');
  const updated: Bookmark = {
    ...existing,
    isFavorite: !existing.isFavorite,
    updatedAt: Date.now(),
  };
  await db.bookmarks.put(updated);
  return updated;
}

export async function moveBookmarkToCollection(
  id: string,
  collectionId: string | null
): Promise<Bookmark> {
  return updateBookmark(id, { collectionId });
}

export async function softDeleteBookmark(id: string): Promise<void> {
  const existing = await db.bookmarks.get(id);
  if (!existing) return;
  await db.bookmarks.update(id, {
    deletedAt: Date.now(),
    updatedAt: Date.now(),
  });
}

export async function restoreBookmark(id: string): Promise<void> {
  await db.bookmarks.update(id, {
    deletedAt: null,
    updatedAt: Date.now(),
  });
}

export async function permanentlyDeleteBookmark(id: string): Promise<void> {
  const existing = await db.bookmarks.get(id);
  await db.transaction('rw', [db.bookmarks, db.bookmarkTags, db.images], async () => {
    await db.bookmarks.delete(id);
    await db.bookmarkTags.where('bookmarkId').equals(id).delete();
    if (existing?.imageId) {
      await db.images.delete(existing.imageId);
    }
  });
}

export async function emptyTrash(): Promise<number> {
  const trashed = await db.bookmarks.filter((b) => b.deletedAt !== null).toArray();
  const ids = trashed.map((b) => b.id);
  const imageIds = trashed.map((b) => b.imageId).filter((id): id is string => Boolean(id));

  await db.transaction('rw', [db.bookmarks, db.bookmarkTags, db.images], async () => {
    await db.bookmarks.bulkDelete(ids);
    for (const id of ids) {
      await db.bookmarkTags.where('bookmarkId').equals(id).delete();
    }
    if (imageIds.length > 0) {
      await db.images.bulkDelete(imageIds);
    }
  });

  return ids.length;
}

export async function createCollection(input: {
  name: string;
  description?: string;
  coverImage?: string;
  color?: string;
}): Promise<Collection> {
  const name = sanitizeTextInput(input.name, 120);
  if (!name) {
    throw new Error('Collection name is required.');
  }
  const now = Date.now();
  const col: Collection = {
    id: generateId('col'),
    name,
    description: sanitizeTextInput(input.description ?? '', 1000),
    coverImage:
      input.coverImage && isSafeHttpUrl(input.coverImage) ? input.coverImage.trim() : '',
    color: input.color ?? '#4F46E5',
    isDefault: false,
    createdAt: now,
    updatedAt: now,
  };
  await db.collections.add(col);
  return col;
}

export async function updateCollection(
  id: string,
  patch: Partial<Pick<Collection, 'name' | 'description' | 'coverImage' | 'color'>>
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
    color: patch.color ?? existing.color,
    updatedAt: Date.now(),
  };
  await db.collections.put(updated);
  return updated;
}

export async function deleteCollection(
  id: string,
  strategy: 'move-to-unorganized' | 'trash-bookmarks'
): Promise<void> {
  await db.transaction('rw', [db.collections, db.bookmarks], async () => {
    const affected = await db.bookmarks.where('collectionId').equals(id).toArray();
    const now = Date.now();
    for (const bm of affected) {
      if (strategy === 'trash-bookmarks') {
        await db.bookmarks.update(bm.id, {
          collectionId: null,
          deletedAt: bm.deletedAt ?? now,
          updatedAt: now,
        });
      } else {
        await db.bookmarks.update(bm.id, {
          collectionId: null,
          updatedAt: now,
        });
      }
    }
    await db.collections.delete(id);
  });
}
