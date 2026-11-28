import { SupabaseClient } from '@supabase/supabase-js';
import { Bookmark, ContentCategory, FilterCriteria, ItemKind } from '../types';
import {
  formatSupabaseError,
  requireSupabaseClient,
  toEpochMs,
  toIsoString,
} from './repositoryUtils';
import { syncBookmarkTagJoins } from './tagRepository';

export interface BookmarkRow {
  id: string;
  title: string;
  url: string;
  normalized_url: string;
  domain: string;
  description: string;
  note: string;
  image_url: string;
  thumbnail_url: string;
  favicon_url: string;
  category: ContentCategory;
  kind: ItemKind;
  collection_id: string | null;
  image_id: string | null;
  source_info: string | null;
  is_favorite: boolean;
  created_at: string;
  updated_at: string;
  deleted_at: string | null;
  bookmark_tags?: Array<{
    tag_id: string;
    tags: { id: string; name: string } | Array<{ id: string; name: string }> | null;
  }>;
}

export function mapBookmarkRow(row: BookmarkRow): Bookmark {
  const tags: string[] = [];
  if (Array.isArray(row.bookmark_tags)) {
    for (const join of row.bookmark_tags) {
      if (Array.isArray(join.tags)) {
        for (const t of join.tags) {
          if (t?.name) tags.push(t.name);
        }
      } else if (join.tags?.name) {
        tags.push(join.tags.name);
      }
    }
  }

  return {
    id: row.id,
    title: row.title,
    url: row.url,
    normalizedUrl: row.normalized_url,
    domain: row.domain ?? '',
    description: row.description ?? '',
    thumbnailUrl: row.thumbnail_url || row.image_url || '',
    faviconUrl: row.favicon_url ?? '',
    category: row.category,
    kind: row.kind,
    collectionId: row.collection_id,
    tags: Array.from(new Set(tags)),
    notes: row.note ?? '',
    isFavorite: Boolean(row.is_favorite),
    imageId: row.image_id,
    sourceInfo: row.source_info ?? undefined,
    createdAt: toEpochMs(row.created_at),
    updatedAt: toEpochMs(row.updated_at),
    deletedAt: row.deleted_at ? toEpochMs(row.deleted_at) : null,
  };
}

export function mapBookmarkToRow(bm: Bookmark): Omit<BookmarkRow, 'bookmark_tags'> {
  return {
    id: bm.id,
    title: bm.title,
    url: bm.url,
    normalized_url: bm.normalizedUrl,
    domain: bm.domain ?? '',
    description: bm.description ?? '',
    note: bm.notes ?? '',
    image_url: bm.kind === 'image' && !bm.url.startsWith('savealink-image://') ? bm.url : '',
    thumbnail_url: bm.thumbnailUrl ?? '',
    favicon_url: bm.faviconUrl ?? '',
    category: bm.category,
    kind: bm.kind,
    collection_id: bm.collectionId ?? null,
    image_id: bm.imageId ?? null,
    source_info: bm.sourceInfo ?? null,
    is_favorite: Boolean(bm.isFavorite),
    created_at: toIsoString(bm.createdAt),
    updated_at: toIsoString(bm.updatedAt),
    deleted_at: bm.deletedAt ? toIsoString(bm.deletedAt) : null,
  };
}

const BOOKMARK_SELECT = '*, bookmark_tags(tag_id, tags(id, name))';

export async function getBookmarkById(
  id: string,
  client?: SupabaseClient | null
): Promise<Bookmark | null> {
  const sb = requireSupabaseClient(client);
  const { data, error } = await sb
    .from('bookmarks')
    .select(BOOKMARK_SELECT)
    .eq('id', id)
    .maybeSingle();

  if (error) {
    throw formatSupabaseError(error, 'Failed to load bookmark from cloud.');
  }

  return data ? mapBookmarkRow(data as BookmarkRow) : null;
}

export async function listBookmarks(
  options?: { limit?: number; offset?: number },
  client?: SupabaseClient | null
): Promise<Bookmark[]> {
  const sb = requireSupabaseClient(client);
  let query = sb
    .from('bookmarks')
    .select(BOOKMARK_SELECT)
    .order('created_at', { ascending: false });

  if (options?.limit !== undefined) {
    const from = options.offset ?? 0;
    query = query.range(from, from + options.limit - 1);
  }

  const { data, error } = await query;
  if (error) {
    throw formatSupabaseError(error, 'Failed to load bookmarks from cloud.');
  }

  return ((data ?? []) as BookmarkRow[]).map(mapBookmarkRow);
}

export async function searchBookmarksCloud(
  criteria: FilterCriteria,
  client?: SupabaseClient | null
): Promise<Bookmark[]> {
  const sb = requireSupabaseClient(client);
  let query = sb.from('bookmarks').select(BOOKMARK_SELECT);

  if (criteria.onlyDeleted) {
    query = query.not('deleted_at', 'is', null);
  } else if (!criteria.includeDeleted) {
    query = query.is('deleted_at', null);
  }

  if (criteria.kind && criteria.kind !== 'all') {
    query = query.eq('kind', criteria.kind);
  }

  if (criteria.favoritesOnly) {
    query = query.eq('is_favorite', true);
  }

  if (criteria.collectionId && criteria.collectionId !== 'all') {
    if (criteria.collectionId === 'unorganized') {
      query = query.is('collection_id', null);
    } else {
      query = query.eq('collection_id', criteria.collectionId);
    }
  }

  if (criteria.category && criteria.category !== 'all') {
    query = query.eq('category', criteria.category);
  }

  if (criteria.recentDays) {
    const cutoffIso = toIsoString(Date.now() - criteria.recentDays * 24 * 60 * 60 * 1000);
    query = query.gte('created_at', cutoffIso);
  }

  const q = criteria.query.trim();
  if (q) {
    const safeQ = q.replace(/[,()]/g, ' ');
    query = query.or(
      `title.ilike.%${safeQ}%,url.ilike.%${safeQ}%,description.ilike.%${safeQ}%,note.ilike.%${safeQ}%`
    );
  }

  switch (criteria.sortBy) {
    case 'oldest':
      query = query.order('created_at', { ascending: true });
      break;
    case 'alpha-asc':
      query = query.order('title', { ascending: true });
      break;
    case 'alpha-desc':
      query = query.order('title', { ascending: false });
      break;
    case 'updated':
      query = query.order('updated_at', { ascending: false });
      break;
    case 'newest':
    default:
      query = query.order('created_at', { ascending: false });
      break;
  }

  const { data, error } = await query;
  if (error) {
    throw formatSupabaseError(error, 'Failed to search bookmarks in cloud.');
  }

  let results = ((data ?? []) as BookmarkRow[]).map(mapBookmarkRow);
  if (criteria.tag && criteria.tag !== 'all') {
    const target = criteria.tag.toLowerCase();
    results = results.filter((b) => b.tags.some((t) => t.toLowerCase() === target));
  }
  return results;
}

export async function upsertBookmarkWithTags(
  bookmark: Bookmark,
  client?: SupabaseClient | null
): Promise<Bookmark> {
  const sb = requireSupabaseClient(client);
  const row = mapBookmarkToRow(bookmark);

  const { data, error } = await sb
    .from('bookmarks')
    .upsert(row, { onConflict: 'id' })
    .select('*')
    .single();

  if (error || !data) {
    throw formatSupabaseError(error, 'Failed to save bookmark to cloud.');
  }

  await syncBookmarkTagJoins(bookmark.id, bookmark.tags, sb);
  return {
    ...mapBookmarkRow(data as BookmarkRow),
    tags: bookmark.tags,
  };
}

export async function deleteBookmarkRecord(
  id: string,
  client?: SupabaseClient | null
): Promise<void> {
  const sb = requireSupabaseClient(client);
  const { error } = await sb.from('bookmarks').delete().eq('id', id);
  if (error) {
    throw formatSupabaseError(error, 'Failed to delete bookmark from cloud.');
  }
}

export async function deleteBookmarksBatch(
  ids: string[],
  client?: SupabaseClient | null
): Promise<void> {
  if (ids.length === 0) return;
  const sb = requireSupabaseClient(client);
  const { error } = await sb.from('bookmarks').delete().in('id', ids);
  if (error) {
    throw formatSupabaseError(error, 'Failed to delete bookmarks from cloud.');
  }
}

