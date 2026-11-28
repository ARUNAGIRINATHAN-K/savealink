import { SupabaseClient } from '@supabase/supabase-js';
import { Collection } from '../types';
import {
  formatSupabaseError,
  requireSupabaseClient,
  toEpochMs,
  toIsoString,
} from './repositoryUtils';

export interface CollectionRow {
  id: string;
  name: string;
  description: string;
  color: string;
  cover_image_path: string;
  cover_image_url: string;
  sort_order: number;
  is_default: boolean;
  created_at: string;
  updated_at: string;
}

export function mapCollectionRow(row: CollectionRow): Collection {
  return {
    id: row.id,
    name: row.name,
    description: row.description ?? '',
    coverImage: row.cover_image_url ?? '',
    coverImagePath: row.cover_image_path ?? '',
    color: row.color || '#4F46E5',
    sortOrder: row.sort_order ?? 0,
    isDefault: Boolean(row.is_default),
    createdAt: toEpochMs(row.created_at),
    updatedAt: toEpochMs(row.updated_at),
  };
}

export function mapCollectionToRow(col: Collection): CollectionRow {
  return {
    id: col.id,
    name: col.name,
    description: col.description ?? '',
    color: col.color || '#4F46E5',
    cover_image_path: col.coverImagePath ?? '',
    cover_image_url: col.coverImage ?? '',
    sort_order: col.sortOrder ?? 0,
    is_default: Boolean(col.isDefault),
    created_at: toIsoString(col.createdAt),
    updated_at: toIsoString(col.updatedAt),
  };
}

export async function listCollections(client?: SupabaseClient | null): Promise<Collection[]> {
  const sb = requireSupabaseClient(client);
  const { data, error } = await sb
    .from('collections')
    .select('*')
    .order('sort_order', { ascending: true })
    .order('name', { ascending: true });

  if (error) {
    throw formatSupabaseError(error, 'Failed to load collections from cloud.');
  }

  return ((data ?? []) as CollectionRow[]).map(mapCollectionRow);
}

export async function upsertCollection(
  col: Collection,
  client?: SupabaseClient | null
): Promise<Collection> {
  const sb = requireSupabaseClient(client);
  const row = mapCollectionToRow(col);
  const { data, error } = await sb
    .from('collections')
    .upsert(row, { onConflict: 'id' })
    .select('*')
    .single();

  if (error || !data) {
    throw formatSupabaseError(error, 'Failed to save collection to cloud.');
  }

  return mapCollectionRow(data as CollectionRow);
}

export async function upsertCollectionsBatch(
  cols: Collection[],
  client?: SupabaseClient | null
): Promise<Collection[]> {
  if (cols.length === 0) return [];
  const sb = requireSupabaseClient(client);
  const rows = cols.map(mapCollectionToRow);
  const { data, error } = await sb
    .from('collections')
    .upsert(rows, { onConflict: 'id' })
    .select('*');

  if (error) {
    throw formatSupabaseError(error, 'Failed to save collections to cloud.');
  }

  return ((data ?? []) as CollectionRow[]).map(mapCollectionRow);
}

export async function deleteCollectionRecord(
  id: string,
  client?: SupabaseClient | null
): Promise<void> {
  const sb = requireSupabaseClient(client);
  const { error } = await sb.from('collections').delete().eq('id', id);
  if (error) {
    throw formatSupabaseError(error, 'Failed to delete collection from cloud.');
  }
}

