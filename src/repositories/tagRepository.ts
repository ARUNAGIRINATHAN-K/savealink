import { SupabaseClient } from '@supabase/supabase-js';
import { TagRecord } from '../types';
import {
  formatSupabaseError,
  requireSupabaseClient,
  toEpochMs,
  toIsoString,
} from './repositoryUtils';

export interface TagRow {
  id: string;
  name: string;
  color: string | null;
  created_at: string;
  updated_at: string;
}

export function mapTagRow(row: TagRow): TagRecord {
  return {
    id: row.id,
    name: row.name,
    color: row.color ?? null,
    createdAt: toEpochMs(row.created_at),
    updatedAt: toEpochMs(row.updated_at),
  };
}

export async function listTags(client?: SupabaseClient | null): Promise<TagRecord[]> {
  const sb = requireSupabaseClient(client);
  const { data, error } = await sb.from('tags').select('*').order('name', { ascending: true });

  if (error) {
    throw formatSupabaseError(error, 'Failed to load tags from cloud.');
  }

  return ((data ?? []) as TagRow[]).map(mapTagRow);
}

export async function upsertTagsByName(
  names: string[],
  client?: SupabaseClient | null
): Promise<TagRecord[]> {
  const cleanNames = Array.from(
    new Set(names.map((n) => n.trim().replace(/^#+/, '').toLowerCase()).filter(Boolean))
  );
  if (cleanNames.length === 0) return [];

  const sb = requireSupabaseClient(client);
  const { data: existing, error: fetchErr } = await sb
    .from('tags')
    .select('*')
    .in('name', cleanNames);

  if (fetchErr) {
    throw formatSupabaseError(fetchErr, 'Failed to look up existing tags.');
  }

  const existingMap = new Map<string, TagRecord>();
  for (const row of (existing ?? []) as TagRow[]) {
    existingMap.set(row.name, mapTagRow(row));
  }

  const missingNames = cleanNames.filter((n) => !existingMap.has(n));
  if (missingNames.length > 0) {
    const nowIso = toIsoString(Date.now());
    const toInsert = missingNames.map((name) => ({
      name,
      created_at: nowIso,
      updated_at: nowIso,
    }));
    const { data: inserted, error: insertErr } = await sb
      .from('tags')
      .upsert(toInsert, { onConflict: 'name' })
      .select('*');

    if (insertErr) {
      throw formatSupabaseError(insertErr, 'Failed to create tags in cloud.');
    }

    for (const row of (inserted ?? []) as TagRow[]) {
      existingMap.set(row.name, mapTagRow(row));
    }
  }

  return cleanNames.map((n) => existingMap.get(n)).filter((t): t is TagRecord => Boolean(t));
}

export async function syncBookmarkTagJoins(
  bookmarkId: string,
  tagNames: string[],
  client?: SupabaseClient | null
): Promise<TagRecord[]> {
  const sb = requireSupabaseClient(client);
  const tags = await upsertTagsByName(tagNames, sb);

  const { error: delErr } = await sb.from('bookmark_tags').delete().eq('bookmark_id', bookmarkId);
  if (delErr) {
    throw formatSupabaseError(delErr, 'Failed to update bookmark tags.');
  }

  if (tags.length > 0) {
    const joins = tags.map((tag) => ({
      bookmark_id: bookmarkId,
      tag_id: tag.id,
    }));
    const { error: insErr } = await sb
      .from('bookmark_tags')
      .upsert(joins, { onConflict: 'bookmark_id,tag_id' });

    if (insErr) {
      throw formatSupabaseError(insErr, 'Failed to link tags to bookmark.');
    }
  }

  return tags;
}

export async function updateTagRecord(
  id: string,
  patch: { name?: string; color?: string | null },
  client?: SupabaseClient | null
): Promise<TagRecord> {
  const sb = requireSupabaseClient(client);
  const updatePayload: Record<string, unknown> = {
    updated_at: toIsoString(Date.now()),
  };
  if (patch.name !== undefined) {
    const cleaned = patch.name.trim().replace(/^#+/, '').toLowerCase();
    if (!cleaned) throw new Error('Tag name cannot be empty.');
    updatePayload.name = cleaned;
  }
  if (patch.color !== undefined) {
    updatePayload.color = patch.color;
  }

  const { data, error } = await sb
    .from('tags')
    .update(updatePayload)
    .eq('id', id)
    .select('*')
    .single();

  if (error || !data) {
    throw formatSupabaseError(error, 'Failed to update tag.');
  }

  return mapTagRow(data as TagRow);
}

export async function deleteTagRecord(id: string, client?: SupabaseClient | null): Promise<void> {
  const sb = requireSupabaseClient(client);
  const { error } = await sb.from('tags').delete().eq('id', id);
  if (error) {
    throw formatSupabaseError(error, 'Failed to delete tag.');
  }
}

