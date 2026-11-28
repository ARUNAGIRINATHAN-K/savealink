import assert from 'node:assert/strict';
import test from 'node:test';
import type { SupabaseClient } from '@supabase/supabase-js';
import {
  deleteAssetRecord,
  getAssetById,
  upsertAsset,
} from '../repositories/assetRepository';
import {
  deleteBookmarkRecord,
  listBookmarks,
  searchBookmarksCloud,
  upsertBookmarkWithTags,
} from '../repositories/bookmarkRepository';
import {
  deleteCollectionRecord,
  listCollections,
  upsertCollection,
} from '../repositories/collectionRepository';
import {
  deleteTagRecord,
  syncBookmarkTagJoins,
  updateTagRecord,
} from '../repositories/tagRepository';
import {
  buildStoragePath,
  detectImageMimeFromBytes,
  removeStorageObjectSafe,
  uploadImageWithThumbnail,
  validateImageUploadStrict,
} from './storageService';
import { AssetRecord, Bookmark, Collection } from '../types';

interface MockDbState {
  collections: Record<string, unknown>[];
  bookmarks: Record<string, unknown>[];
  tags: Record<string, unknown>[];
  bookmark_tags: Record<string, unknown>[];
  assets: Record<string, unknown>[];
  storage: Map<string, { bucket: string; path: string; body: Blob }>;
}

function createMockSupabase(initial?: Partial<MockDbState>): {
  client: SupabaseClient;
  state: MockDbState;
  calls: Array<{ table: string; op: string }>;
} {
  const state: MockDbState = {
    collections: initial?.collections ?? [],
    bookmarks: initial?.bookmarks ?? [],
    tags: initial?.tags ?? [],
    bookmark_tags: initial?.bookmark_tags ?? [],
    assets: initial?.assets ?? [],
    storage: initial?.storage ?? new Map(),
  };
  const calls: Array<{ table: string; op: string }> = [];

  const client = {
    from(table: keyof Omit<MockDbState, 'storage'>) {
      let rows = [...state[table]];
      const filters: Array<(r: Record<string, unknown>) => boolean> = [];
      let pendingOp: 'select' | 'upsert' | 'update' | 'delete' = 'select';
      let pendingPayload: unknown = null;
      let onConflictKey: string | undefined;

      const applyFilters = (list: Record<string, unknown>[]) =>
        list.filter((r) => filters.every((fn) => fn(r)));

      const builder: Record<string, unknown> = {
        select() {
          return builder;
        },
        upsert(payload: unknown, opts?: { onConflict?: string }) {
          pendingOp = 'upsert';
          pendingPayload = payload;
          onConflictKey = opts?.onConflict;
          return builder;
        },
        update(payload: unknown) {
          pendingOp = 'update';
          pendingPayload = payload;
          return builder;
        },
        delete() {
          pendingOp = 'delete';
          return builder;
        },
        eq(col: string, val: unknown) {
          filters.push((r) => r[col] === val);
          return builder;
        },
        is(col: string, val: unknown) {
          filters.push((r) => r[col] === val);
          return builder;
        },
        not(col: string, op: string, val: unknown) {
          if (op === 'is' && val === null) {
            filters.push((r) => r[col] !== null && r[col] !== undefined);
          }
          return builder;
        },
        in(col: string, vals: unknown[]) {
          filters.push((r) => vals.includes(r[col]));
          return builder;
        },
        gte(col: string, val: string) {
          filters.push((r) => String(r[col] ?? '') >= val);
          return builder;
        },
        or(expr: string) {
          const match = expr.match(/%([^%]+)%/);
          const needle = (match?.[1] ?? '').toLowerCase();
          if (needle) {
            filters.push((r) =>
              [r.title, r.url, r.description, r.note]
                .map((v) => String(v ?? '').toLowerCase())
                .some((s) => s.includes(needle))
            );
          }
          return builder;
        },
        order() {
          return builder;
        },
        range() {
          return builder;
        },
        async single() {
          const res = await (builder.then as (cb: (v: unknown) => unknown) => Promise<unknown>)((v) => v);
          const typed = res as { data: unknown[]; error: unknown };
          return { data: typed.data?.[0] ?? null, error: typed.error };
        },
        async maybeSingle() {
          const res = await (builder.then as (cb: (v: unknown) => unknown) => Promise<unknown>)((v) => v);
          const typed = res as { data: unknown[]; error: unknown };
          return { data: typed.data?.[0] ?? null, error: typed.error };
        },
        then(resolve: (value: { data: unknown; error: null }) => unknown) {
          calls.push({ table, op: pendingOp });

          if (pendingOp === 'upsert') {
            const list = Array.isArray(pendingPayload) ? pendingPayload : [pendingPayload];
            const saved: Record<string, unknown>[] = [];
            for (const rawItem of list) {
              const item = { ...(rawItem as Record<string, unknown>) };
              if (!item.id && table === 'tags') {
                item.id = `00000000-0000-4000-8000-${String(state.tags.length + 1).padStart(12, '0')}`;
              }
              const conflictCols = (onConflictKey ?? 'id').split(',');
              const idx = state[table].findIndex((existing) =>
                conflictCols.every((c) => existing[c] === item[c])
              );
              if (idx >= 0) {
                state[table][idx] = { ...state[table][idx], ...item };
                saved.push(state[table][idx]);
              } else {
                state[table].push(item);
                saved.push(item);
              }
            }
            return Promise.resolve(resolve({ data: saved, error: null }));
          }

          if (pendingOp === 'update') {
            const patch = pendingPayload as Record<string, unknown>;
            const matched = applyFilters(state[table]);
            for (const row of matched) {
              Object.assign(row, patch);
            }
            return Promise.resolve(resolve({ data: matched, error: null }));
          }

          if (pendingOp === 'delete') {
            const toDelete = new Set(applyFilters(state[table]));
            state[table] = state[table].filter((r) => !toDelete.has(r));
            return Promise.resolve(resolve({ data: [], error: null }));
          }

          rows = applyFilters(state[table]);
          if (table === 'bookmarks') {
            rows = rows.map((bm) => {
              const joins = state.bookmark_tags
                .filter((j) => j.bookmark_id === bm.id)
                .map((j) => ({
                  tag_id: j.tag_id,
                  tags: state.tags.find((t) => t.id === j.tag_id) ?? null,
                }));
              return { ...bm, bookmark_tags: joins };
            });
          }
          return Promise.resolve(resolve({ data: rows, error: null }));
        },
      };

      return builder;
    },
    storage: {
      from(bucket: string) {
        return {
          async upload(path: string, body: Blob) {
            state.storage.set(`${bucket}/${path}`, { bucket, path, body });
            return { data: { path }, error: null };
          },
          getPublicUrl(path: string) {
            return {
              data: { publicUrl: `https://example.supabase.co/storage/v1/object/public/${bucket}/${path}` },
            };
          },
          async remove(paths: string[]) {
            for (const p of paths) {
              state.storage.delete(`${bucket}/${p}`);
            }
            return { data: [], error: null };
          },
          async download(path: string) {
            const entry = state.storage.get(`${bucket}/${path}`);
            return { data: entry?.body ?? null, error: entry ? null : { message: 'Not found' } };
          },
        };
      },
    },
  } as unknown as SupabaseClient;

  return { client, state, calls };
}

test('collectionRepository CRUD works against Supabase client', async () => {
  const { client } = createMockSupabase();
  const col: Collection = {
    id: '11111111-1111-4111-8111-111111111111',
    name: 'Cloud Architecture',
    description: 'System design links',
    coverImage: '',
    coverImagePath: '',
    color: '#4F46E5',
    sortOrder: 0,
    isDefault: false,
    createdAt: 1700000000000,
    updatedAt: 1700000000000,
  };

  const saved = await upsertCollection(col, client);
  assert.equal(saved.name, 'Cloud Architecture');

  const all = await listCollections(client);
  assert.equal(all.length, 1);
  assert.equal(all[0].id, col.id);

  await deleteCollectionRecord(col.id, client);
  const afterDelete = await listCollections(client);
  assert.equal(afterDelete.length, 0);
});

test('bookmarkRepository CRUD, tag sync, and cloud search work', async () => {
  const { client, state } = createMockSupabase();
  const bm: Bookmark = {
    id: '22222222-2222-4222-8222-222222222222',
    title: 'Supabase Docs',
    url: 'https://supabase.com/docs',
    normalizedUrl: 'https://supabase.com/docs',
    domain: 'supabase.com',
    description: 'Postgres and Storage docs',
    thumbnailUrl: '',
    faviconUrl: '',
    category: 'learning',
    kind: 'link',
    collectionId: null,
    tags: ['supabase', 'postgres'],
    notes: 'Check storage policies',
    isFavorite: true,
    imageId: null,
    createdAt: 1700000000000,
    updatedAt: 1700000000000,
    deletedAt: null,
  };

  await upsertBookmarkWithTags(bm, client);
  assert.equal(state.bookmarks.length, 1);
  assert.equal(state.tags.length, 2);
  assert.equal(state.bookmark_tags.length, 2);

  const list = await listBookmarks(undefined, client);
  assert.equal(list.length, 1);
  assert.deepEqual(list[0].tags.sort(), ['postgres', 'supabase']);

  const searched = await searchBookmarksCloud(
    { query: 'Postgres', favoritesOnly: true, sortBy: 'newest' },
    client
  );
  assert.equal(searched.length, 1);

  await deleteBookmarkRecord(bm.id, client);
  assert.equal(state.bookmarks.length, 0);
});

test('tagRepository sync prevents duplicates and supports update/delete', async () => {
  const { client, state } = createMockSupabase();
  const bmId = '33333333-3333-4333-8333-333333333333';
  const tags = await syncBookmarkTagJoins(bmId, ['Design', 'design', '#UI'], client);
  assert.equal(tags.length, 2);
  assert.equal(state.bookmark_tags.length, 2);

  const renamed = await updateTagRecord(tags[0].id, { name: 'architecture' }, client);
  assert.equal(renamed.name, 'architecture');

  await deleteTagRecord(tags[0].id, client);
  assert.equal(state.tags.length, 1);
});

test('storageService validates magic bytes, rejects spoofed files, and cleans up', async () => {
  const pngHeader = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0]);
  const validPng = new Blob([pngHeader], { type: 'image/png' });
  assert.equal(await detectImageMimeFromBytes(validPng), 'image/png');

  const validRes = await validateImageUploadStrict({
    type: 'image/png',
    size: validPng.size,
    name: 'photo.png',
    slice: validPng.slice.bind(validPng),
  });
  assert.equal(validRes.valid, true);
  assert.equal(validRes.extension, 'png');

  // Spoofed .jpg containing plain text
  const spoofed = new Blob(['not an image'], { type: 'text/plain' });
  const spoofedRes = await validateImageUploadStrict({
    type: 'text/plain',
    size: spoofed.size,
    name: 'fake.jpg',
    slice: spoofed.slice.bind(spoofed),
  });
  assert.equal(spoofedRes.valid, false);

  // Oversized > 12MB
  const oversizedRes = await validateImageUploadStrict({
    type: 'image/jpeg',
    size: 13 * 1024 * 1024,
    name: 'huge.jpg',
  });
  assert.equal(oversizedRes.valid, false);

  const path = buildStoragePath('abc', 'original', 'png', new Date('2026-05-09T00:00:00Z'));
  assert.equal(path, '2026/05/abc-original.png');

  const { client, state } = createMockSupabase();
  const uploaded = await uploadImageWithThumbnail(
    {
      assetId: '44444444-4444-4444-8444-444444444444',
      bucket: 'library-images',
      file: validPng,
      mimeType: 'image/png',
      extension: 'png',
      thumbnailBlob: validPng,
    },
    client
  );
  assert.equal(state.storage.size, 2);
  assert.ok(uploaded.publicUrl?.includes('library-images'));
  assert.ok(uploaded.thumbnailUrl?.includes('thumbnails'));

  const asset: AssetRecord = {
    id: uploaded.assetId,
    bookmarkId: null,
    collectionId: null,
    bucket: uploaded.bucket,
    storagePath: uploaded.storagePath,
    thumbnailBucket: uploaded.thumbnailBucket ?? null,
    thumbnailPath: uploaded.thumbnailPath ?? null,
    originalFileName: 'photo.png',
    mimeType: 'image/png',
    fileSize: validPng.size,
    width: 100,
    height: 100,
    assetType: 'library-image',
    createdAt: 1700000000000,
    updatedAt: 1700000000000,
  };
  await upsertAsset(asset, client);
  const fetched = await getAssetById(asset.id, client);
  assert.equal(fetched?.originalFileName, 'photo.png');

  await removeStorageObjectSafe(uploaded.bucket, uploaded.storagePath, client);
  await removeStorageObjectSafe(uploaded.thumbnailBucket, uploaded.thumbnailPath, client);
  await deleteAssetRecord(asset.id, client);
  assert.equal(state.storage.size, 0);
  assert.equal(state.assets.length, 0);
});

