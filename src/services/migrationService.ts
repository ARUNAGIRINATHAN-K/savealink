import { SupabaseClient } from '@supabase/supabase-js';
import { db } from '../database/db';
import { listBookmarks, upsertBookmarkWithTags } from '../repositories/bookmarkRepository';
import { listCollections, upsertCollection } from '../repositories/collectionRepository';
import {
  Bookmark,
  Collection,
  MigrationItemError,
  MigrationReport,
} from '../types';
import { generateUuid, isUuid } from '../utils/format';
import { getSupabaseClient } from '../utils/supabase';
import { uploadAssetToCloudAndCache } from './assetService';
import { isOnline, pullCloudToCache } from './syncService';

const MIGRATION_MAP_KEY = 'savealink_migration_map_v1';

interface MigrationIdMap {
  collections: Record<string, string>;
  images: Record<string, string>;
  bookmarks: Record<string, string>;
}

function loadMigrationMap(): MigrationIdMap {
  if (typeof window === 'undefined') {
    return { collections: {}, images: {}, bookmarks: {} };
  }
  try {
    const raw = window.localStorage.getItem(MIGRATION_MAP_KEY);
    if (!raw) return { collections: {}, images: {}, bookmarks: {} };
    const parsed = JSON.parse(raw) as Partial<MigrationIdMap>;
    return {
      collections: parsed.collections ?? {},
      images: parsed.images ?? {},
      bookmarks: parsed.bookmarks ?? {},
    };
  } catch {
    return { collections: {}, images: {}, bookmarks: {} };
  }
}

function saveMigrationMap(map: MigrationIdMap): void {
  if (typeof window === 'undefined') return;
  window.localStorage.setItem(MIGRATION_MAP_KEY, JSON.stringify(map));
}

export interface LocalMigrationStatus {
  hasLocalData: boolean;
  localCollections: number;
  localBookmarks: number;
  localImages: number;
  unmigratedCount: number;
}

export async function detectLocalMigrationStatus(): Promise<LocalMigrationStatus> {
  const [collections, bookmarks, images] = await Promise.all([
    db.collections.toArray(),
    db.bookmarks.toArray(),
    db.images.toArray(),
  ]);

  const map = loadMigrationMap();
  const unmigratedCols = collections.filter((c) => !isUuid(c.id) && !map.collections[c.id]);
  const unmigratedBms = bookmarks.filter((b) => !isUuid(b.id) && !map.bookmarks[b.id]);
  const unmigratedImgs = images.filter(
    (img) => Boolean(img.blob) && !img.storagePath && !map.images[img.id]
  );

  const unmigratedCount = unmigratedCols.length + unmigratedBms.length + unmigratedImgs.length;

  return {
    hasLocalData: unmigratedCount > 0,
    localCollections: unmigratedCols.length,
    localBookmarks: unmigratedBms.length,
    localImages: unmigratedImgs.length,
    unmigratedCount,
  };
}

/**
 * Migrates local IndexedDB collections, images (Blobs), bookmarks, and tags
 * into Supabase PostgreSQL + Storage without deleting local IndexedDB data.
 */
export async function migrateLocalToCloud(
  options?: { retryOnlyIds?: string[] },
  client?: SupabaseClient | null
): Promise<MigrationReport> {
  const sb = client ?? getSupabaseClient();
  if (!sb) {
    throw new Error(
      'Supabase is not configured. Add VITE_SUPABASE_URL and VITE_SUPABASE_PUBLISHABLE_KEY to .env first.'
    );
  }
  if (!isOnline()) {
    throw new Error('You appear to be offline. Reconnect to migrate local data to the cloud.');
  }

  const retrySet = options?.retryOnlyIds ? new Set(options.retryOnlyIds) : null;
  const idMap = loadMigrationMap();

  const [localCols, localBms, localImgs, existingCloudCols, existingCloudBms] = await Promise.all([
    db.collections.toArray(),
    db.bookmarks.toArray(),
    db.images.toArray(),
    listCollections(sb),
    listBookmarks(undefined, sb),
  ]);

  const cloudColByName = new Map(
    existingCloudCols.map((c) => [c.name.trim().toLowerCase(), c])
  );
  const cloudBookmarkNormUrls = new Set(existingCloudBms.map((b) => b.normalizedUrl));
  const cloudBookmarkIds = new Set(existingCloudBms.map((b) => b.id));

  let totalRecords = 0;
  let successfulRecords = 0;
  let failedRecords = 0;
  let uploadedImages = 0;
  let skippedDuplicates = 0;
  const errors: MigrationItemError[] = [];

  // 1. Migrate collections
  for (const col of localCols) {
    if (isUuid(col.id)) continue;
    if (retrySet && !retrySet.has(col.id)) continue;
    totalRecords++;

    try {
      const existingByName = cloudColByName.get(col.name.trim().toLowerCase());
      if (existingByName) {
        idMap.collections[col.id] = existingByName.id;
        skippedDuplicates++;
        continue;
      }

      const targetId = idMap.collections[col.id] ?? generateUuid();
      const cloudCol: Collection = {
        ...col,
        id: targetId,
      };
      await upsertCollection(cloudCol, sb);
      idMap.collections[col.id] = targetId;
      cloudColByName.set(cloudCol.name.trim().toLowerCase(), cloudCol);
      successfulRecords++;
    } catch (err) {
      failedRecords++;
      errors.push({
        entityType: 'collection',
        localId: col.id,
        label: col.name,
        message: err instanceof Error ? err.message : 'Collection migration failed.',
      });
    }
  }

  // 2. Migrate local image Blobs to Supabase Storage + assets table
  const imageUrlMap = new Map<string, { assetId: string; thumbnailUrl?: string; publicUrl?: string }>();
  for (const img of localImgs) {
    if (img.storagePath || !img.blob) continue;
    if (idMap.images[img.id]) {
      imageUrlMap.set(img.id, { assetId: idMap.images[img.id] });
      continue;
    }
    if (retrySet && !retrySet.has(img.id)) continue;
    totalRecords++;

    try {
      const { asset } = await uploadAssetToCloudAndCache(
        {
          file: img.blob,
          fileName: img.fileName || 'migrated-image.jpg',
          bucket: 'library-images',
          assetType: 'library-image',
        },
        sb
      );
      idMap.images[img.id] = asset.id;
      imageUrlMap.set(img.id, {
        assetId: asset.id,
        thumbnailUrl: asset.thumbnailUrl,
        publicUrl: asset.publicUrl,
      });
      uploadedImages++;
      successfulRecords++;
    } catch (err) {
      failedRecords++;
      errors.push({
        entityType: 'asset',
        localId: img.id,
        label: img.fileName || img.id,
        message: err instanceof Error ? err.message : 'Image upload failed.',
      });
    }
  }

  // 3. Migrate bookmarks + tags
  for (const bm of localBms) {
    if (isUuid(bm.id)) continue;
    if (retrySet && !retrySet.has(bm.id)) continue;
    totalRecords++;

    try {
      const mappedId = idMap.bookmarks[bm.id] ?? generateUuid();
      const mappedColId = bm.collectionId
        ? isUuid(bm.collectionId)
          ? bm.collectionId
          : idMap.collections[bm.collectionId] ?? null
        : null;
      const mappedImgInfo = bm.imageId ? imageUrlMap.get(bm.imageId) : undefined;
      const mappedImgId = bm.imageId
        ? isUuid(bm.imageId)
          ? bm.imageId
          : mappedImgInfo?.assetId ?? idMap.images[bm.imageId] ?? null
        : null;

      if (
        !idMap.bookmarks[bm.id] &&
        (cloudBookmarkIds.has(mappedId) ||
          (!bm.url.startsWith('savealink-image://') &&
            cloudBookmarkNormUrls.has(bm.normalizedUrl)))
      ) {
        idMap.bookmarks[bm.id] = mappedId;
        skippedDuplicates++;
        continue;
      }

      const cloudBm: Bookmark = {
        ...bm,
        id: mappedId,
        collectionId: mappedColId,
        imageId: mappedImgId,
        url: mappedImgId ? `savealink-image://${mappedImgId}` : bm.url,
        thumbnailUrl:
          mappedImgInfo?.thumbnailUrl || mappedImgInfo?.publicUrl || bm.thumbnailUrl,
      };

      await upsertBookmarkWithTags(cloudBm, sb);
      idMap.bookmarks[bm.id] = mappedId;
      cloudBookmarkIds.add(mappedId);
      cloudBookmarkNormUrls.add(cloudBm.normalizedUrl);
      successfulRecords++;
    } catch (err) {
      failedRecords++;
      errors.push({
        entityType: 'bookmark',
        localId: bm.id,
        label: bm.title,
        message: err instanceof Error ? err.message : 'Bookmark migration failed.',
      });
    }
  }

  saveMigrationMap(idMap);
  await pullCloudToCache(sb);

  return {
    totalRecords,
    successfulRecords,
    failedRecords,
    uploadedImages,
    skippedDuplicates,
    errors,
    completedAt: Date.now(),
  };
}

