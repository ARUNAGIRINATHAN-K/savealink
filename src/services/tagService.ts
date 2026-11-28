import { SupabaseClient } from '@supabase/supabase-js';
import { requireSupabaseClient } from '../repositories/repositoryUtils';
import { deleteTagRecord, listTags, updateTagRecord } from '../repositories/tagRepository';
import { TagRecord } from '../types';
import { markSyncSuccess } from './syncService';

export async function getAllTags(client?: SupabaseClient | null): Promise<TagRecord[]> {
  const sb = requireSupabaseClient(client);
  const tags = await listTags(sb);
  markSyncSuccess();
  return tags;
}

export async function updateTag(
  id: string,
  patch: { name?: string; color?: string | null },
  client?: SupabaseClient | null
): Promise<TagRecord> {
  const sb = requireSupabaseClient(client);
  const nextName =
    patch.name !== undefined ? patch.name.trim().replace(/^#+/, '').toLowerCase() : undefined;
  if (patch.name !== undefined && !nextName) {
    throw new Error('Tag name cannot be empty.');
  }

  const saved = await updateTagRecord(id, { ...patch, name: nextName }, sb);
  markSyncSuccess();
  return saved;
}

export async function deleteTag(id: string, client?: SupabaseClient | null): Promise<void> {
  const sb = requireSupabaseClient(client);
  await deleteTagRecord(id, sb);
  markSyncSuccess();
}
