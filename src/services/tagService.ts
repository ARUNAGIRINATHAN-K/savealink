import { SupabaseClient } from '@supabase/supabase-js';
import { db } from '../database/db';
import { deleteTagRecord, listTags, updateTagRecord } from '../repositories/tagRepository';
import { TagRecord } from '../types';
import { isUuid } from '../utils/format';
import { getSupabaseClient } from '../utils/supabase';
import { enqueueSyncMutation, isOnline, markSyncSuccess } from './syncService';

export async function getAllTags(client?: SupabaseClient | null): Promise<TagRecord[]> {
  const sb = client ?? getSupabaseClient();
  if (sb && isOnline()) {
    try {
      const cloudTags = await listTags(sb);
      if (cloudTags.length > 0) {
        await db.tags.bulkPut(cloudTags);
      }
      return cloudTags;
    } catch {
      // Fallback to local cache
    }
  }
  return db.tags.orderBy('name').toArray();
}

export async function updateTag(
  id: string,
  patch: { name?: string; color?: string | null },
  client?: SupabaseClient | null
): Promise<TagRecord> {
  const existing = await db.tags.get(id);
  if (!existing) {
    throw new Error('Tag not found.');
  }

  const nextName =
    patch.name !== undefined
      ? patch.name.trim().replace(/^#+/, '').toLowerCase()
      : existing.name;
  if (!nextName) {
    throw new Error('Tag name cannot be empty.');
  }

  const updated: TagRecord = {
    ...existing,
    name: nextName,
    color: patch.color !== undefined ? patch.color : existing.color ?? null,
    updatedAt: Date.now(),
  };

  await db.tags.put(updated);

  const sb = client ?? getSupabaseClient();
  if (sb && isOnline() && isUuid(id)) {
    try {
      const saved = await updateTagRecord(id, patch, sb);
      await db.tags.put(saved);
      markSyncSuccess();
      return saved;
    } catch (err) {
      await enqueueSyncMutation({
        entityType: 'tag',
        entityId: id,
        operation: 'upsert',
        payload: { id, ...patch },
        lastError: err instanceof Error ? err.message : undefined,
      });
    }
  }

  return updated;
}

export async function deleteTag(id: string, client?: SupabaseClient | null): Promise<void> {
  const existing = await db.tags.get(id);
  await db.transaction('rw', [db.tags, db.bookmarkTags, db.bookmarks], async () => {
    await db.tags.delete(id);
    await db.bookmarkTags.where('tagId').equals(id).delete();
    if (existing) {
      const allBms = await db.bookmarks.toArray();
      for (const bm of allBms) {
        if (bm.tags.includes(existing.name)) {
          await db.bookmarks.update(bm.id, {
            tags: bm.tags.filter((t) => t !== existing.name),
            updatedAt: Date.now(),
          });
        }
      }
    }
  });

  const sb = client ?? getSupabaseClient();
  if (sb && isOnline() && isUuid(id)) {
    try {
      await deleteTagRecord(id, sb);
      markSyncSuccess();
    } catch (err) {
      await enqueueSyncMutation({
        entityType: 'tag',
        entityId: id,
        operation: 'delete',
        payload: { id },
        lastError: err instanceof Error ? err.message : undefined,
      });
    }
  }
}

