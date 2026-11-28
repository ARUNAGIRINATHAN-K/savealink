import { SupabaseClient } from '@supabase/supabase-js';
import JSZip from 'jszip';
import { db } from '../database/db';
import { DEFAULT_SETTINGS, markInitialized } from '../database/migrations';
import { upsertBookmarkWithTags } from '../repositories/bookmarkRepository';
import { upsertCollection } from '../repositories/collectionRepository';
import {
  Bookmark,
  BookmarkTag,
  Collection,
  ExportPayload,
  StorageStats,
  TagRecord,
} from '../types';
import { generateUuid, isUuid } from '../utils/format';
import { getSupabaseClient } from '../utils/supabase';
import { validateImportPayload } from '../utils/validation';
import { getAssetDownloadBlob, uploadAssetToCloudAndCache } from './assetService';
import { isOnline, pullCloudToCache } from './syncService';

export const APP_VERSION = '2.0.0';

function blobToDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error('Failed to encode image data.'));
    reader.readAsDataURL(blob);
  });
}

async function dataUrlToBlob(dataUrl: string): Promise<Blob> {
  const res = await fetch(dataUrl);
  return res.blob();
}

export async function exportLibraryJson(
  options?: { includeUploadedImages?: boolean },
  client?: SupabaseClient | null
): Promise<ExportPayload> {
  const [bookmarks, collections, tags, bookmarkTags, settings, images, assets] = await Promise.all([
    db.bookmarks.toArray(),
    db.collections.toArray(),
    db.tags.toArray(),
    db.bookmarkTags.toArray(),
    db.settings.get('app-settings'),
    options?.includeUploadedImages ? db.images.toArray() : Promise.resolve([]),
    options?.includeUploadedImages ? db.assets.toArray() : Promise.resolve([]),
  ]);

  let embeddedImages: ExportPayload['embeddedImages'];
  if (options?.includeUploadedImages) {
    const seenIds = new Set<string>();
    embeddedImages = [];

    for (const img of images) {
      if (img.blob) {
        seenIds.add(img.id);
        const dataUrl = await blobToDataUrl(img.blob);
        embeddedImages.push({
          id: img.id,
          fileName: img.fileName,
          mimeType: img.mimeType,
          width: img.width,
          height: img.height,
          sizeBytes: img.sizeBytes,
          dataUrl,
        });
      }
    }

    // Download cloud-backed assets that aren't cached as local blobs yet
    for (const asset of assets) {
      if (seenIds.has(asset.id)) continue;
      const downloaded = await getAssetDownloadBlob(asset.id, client);
      if (downloaded) {
        seenIds.add(asset.id);
        const dataUrl = await blobToDataUrl(downloaded.blob);
        embeddedImages.push({
          id: asset.id,
          fileName: asset.originalFileName,
          mimeType: asset.mimeType,
          width: asset.width ?? 0,
          height: asset.height ?? 0,
          sizeBytes: asset.fileSize,
          dataUrl,
        });
      }
    }
  }

  return {
    app: 'savealink',
    version: APP_VERSION,
    exportedAt: Date.now(),
    bookmarks,
    collections,
    tags,
    bookmarkTags,
    settings,
    embeddedImages,
  };
}

export async function exportImagesArchiveZip(
  client?: SupabaseClient | null
): Promise<{ blob: Blob; count: number }> {
  const [images, assets, bookmarks] = await Promise.all([
    db.images.toArray(),
    db.assets.toArray(),
    db.bookmarks.filter((b) => b.kind === 'image' && b.deletedAt === null).toArray(),
  ]);

  const zip = new JSZip();
  const manifest: Array<Record<string, unknown>> = [];
  const exportedIds = new Set<string>();

  for (const img of images) {
    if (img.blob) {
      exportedIds.add(img.id);
      const safeName = `${img.id}_${img.fileName.replace(/[^a-zA-Z0-9._-]/g, '_')}`;
      zip.file(`uploaded-images/${safeName}`, img.blob);
      manifest.push({
        id: img.id,
        bookmarkId: img.bookmarkId,
        fileName: img.fileName,
        zipPath: `uploaded-images/${safeName}`,
        mimeType: img.mimeType,
        width: img.width,
        height: img.height,
        sizeBytes: img.sizeBytes,
      });
    }
  }

  for (const asset of assets) {
    if (exportedIds.has(asset.id)) continue;
    const downloaded = await getAssetDownloadBlob(asset.id, client);
    if (downloaded) {
      exportedIds.add(asset.id);
      const safeName = `${asset.id}_${asset.originalFileName.replace(/[^a-zA-Z0-9._-]/g, '_')}`;
      zip.file(`uploaded-images/${safeName}`, downloaded.blob);
      manifest.push({
        id: asset.id,
        bookmarkId: asset.bookmarkId,
        fileName: asset.originalFileName,
        zipPath: `uploaded-images/${safeName}`,
        mimeType: asset.mimeType,
        width: asset.width ?? 0,
        height: asset.height ?? 0,
        sizeBytes: asset.fileSize,
      });
    }
  }

  zip.file(
    'images-manifest.json',
    JSON.stringify(
      {
        app: 'savealink',
        version: APP_VERSION,
        exportedAt: Date.now(),
        uploadedImages: manifest,
        imageBookmarks: bookmarks,
      },
      null,
      2
    )
  );

  const blob = await zip.generateAsync({ type: 'blob' });
  return { blob, count: exportedIds.size + bookmarks.length };
}

export interface ImportSummary {
  bookmarksAdded: number;
  bookmarksSkippedDuplicates: number;
  collectionsImported: number;
  imagesRestored: number;
}

export async function importLibraryJson(
  rawJson: unknown,
  mode: 'merge' | 'replace',
  client?: SupabaseClient | null
): Promise<ImportSummary> {
  const validation = validateImportPayload(rawJson);
  if (!validation.valid || !validation.payload) {
    throw new Error(validation.error ?? 'Invalid JSON backup file.');
  }

  const payload = validation.payload;
  const sb = client ?? getSupabaseClient();
  const cloudReady = Boolean(sb && isOnline());

  let bookmarksAdded = 0;
  let bookmarksSkippedDuplicates = 0;
  let collectionsImported = 0;
  let imagesRestored = 0;

  if (mode === 'replace') {
    await db.transaction(
      'rw',
      [db.bookmarks, db.collections, db.tags, db.bookmarkTags, db.images, db.assets, db.syncQueue],
      async () => {
        await db.bookmarks.clear();
        await db.collections.clear();
        await db.tags.clear();
        await db.bookmarkTags.clear();
        await db.images.clear();
        await db.assets.clear();
        await db.syncQueue.clear();
      }
    );

    if (cloudReady && sb) {
      await sb.from('bookmark_tags').delete().neq('bookmark_id', '00000000-0000-0000-0000-000000000000');
      await sb.from('bookmarks').delete().neq('id', '00000000-0000-0000-0000-000000000000');
      await sb.from('collections').delete().neq('id', '00000000-0000-0000-0000-000000000000');
    }
  }

  const existingCols = await db.collections.toArray();
  const colIdMap = new Map<string, string>();
  const existingColIds = new Set(existingCols.map((c) => c.id));

  for (const col of payload.collections) {
    const targetId = isUuid(col.id) ? col.id : generateUuid();
    colIdMap.set(col.id, targetId);
    if (!existingColIds.has(targetId)) {
      const normalizedCol: Collection = { ...col, id: targetId };
      await db.collections.put(normalizedCol);
      if (cloudReady && sb) {
        await upsertCollection(normalizedCol, sb);
      }
      existingColIds.add(targetId);
      collectionsImported++;
    }
  }

  const imgIdMap = new Map<string, { assetId: string; thumbnailUrl?: string }>();
  if (payload.embeddedImages && payload.embeddedImages.length > 0) {
    for (const emb of payload.embeddedImages) {
      try {
        const blob = await dataUrlToBlob(emb.dataUrl);
        if (!blob.type.startsWith('image/')) continue;
        const { asset } = await uploadAssetToCloudAndCache(
          {
            file: blob,
            fileName: emb.fileName,
            bucket: 'library-images',
            assetType: 'library-image',
          },
          sb
        );
        imgIdMap.set(emb.id, { assetId: asset.id, thumbnailUrl: asset.thumbnailUrl });
        imagesRestored++;
      } catch {
        // Skip invalid embedded image
      }
    }
  }

  const existingBookmarks = await db.bookmarks.toArray();
  const existingNormUrls = new Set(existingBookmarks.map((b) => b.normalizedUrl));
  const existingIds = new Set(existingBookmarks.map((b) => b.id));
  const tagRecords: TagRecord[] = [];
  const joinRecords: BookmarkTag[] = [];
  const existingTags = await db.tags.toArray();
  const tagByName = new Map(existingTags.map((t) => [t.name, t]));

  for (const bm of payload.bookmarks) {
    const targetId = isUuid(bm.id) ? bm.id : generateUuid();
    if (
      mode === 'merge' &&
      (existingNormUrls.has(bm.normalizedUrl) || existingIds.has(targetId) || existingIds.has(bm.id))
    ) {
      bookmarksSkippedDuplicates++;
      continue;
    }

    const mappedColId = bm.collectionId ? colIdMap.get(bm.collectionId) ?? bm.collectionId : null;
    const mappedImg = bm.imageId ? imgIdMap.get(bm.imageId) : undefined;
    const targetImgId = mappedImg?.assetId ?? (bm.imageId && isUuid(bm.imageId) ? bm.imageId : null);

    const safeBookmark: Bookmark = {
      ...bm,
      id: targetId,
      collectionId: mappedColId && existingColIds.has(mappedColId) ? mappedColId : null,
      imageId: targetImgId,
      url: targetImgId ? `savealink-image://${targetImgId}` : bm.url,
      thumbnailUrl: mappedImg?.thumbnailUrl || bm.thumbnailUrl,
    };

    await db.bookmarks.put(safeBookmark);
    if (cloudReady && sb) {
      await upsertBookmarkWithTags(safeBookmark, sb);
    }

    existingNormUrls.add(safeBookmark.normalizedUrl);
    existingIds.add(safeBookmark.id);
    bookmarksAdded++;

    for (const tagName of safeBookmark.tags) {
      const clean = tagName.trim().toLowerCase();
      if (!clean) continue;
      let tagRec = tagByName.get(clean);
      if (!tagRec) {
        tagRec = {
          id: `tag_${clean}`,
          name: clean,
          createdAt: Date.now(),
        };
        tagByName.set(clean, tagRec);
        tagRecords.push(tagRec);
      }
      joinRecords.push({
        id: `${safeBookmark.id}__${tagRec.id}`,
        bookmarkId: safeBookmark.id,
        tagId: tagRec.id,
      });
    }
  }

  if (tagRecords.length > 0) await db.tags.bulkPut(tagRecords);
  if (joinRecords.length > 0) await db.bookmarkTags.bulkPut(joinRecords);

  if (cloudReady && sb) {
    await pullCloudToCache(sb);
  }

  markInitialized();
  return {
    bookmarksAdded,
    bookmarksSkippedDuplicates,
    collectionsImported,
    imagesRestored,
  };
}

export async function clearAllUserData(): Promise<void> {
  await db.transaction(
    'rw',
    [db.bookmarks, db.collections, db.tags, db.bookmarkTags, db.images, db.assets, db.syncQueue, db.settings],
    async () => {
      await db.bookmarks.clear();
      await db.collections.clear();
      await db.tags.clear();
      await db.bookmarkTags.clear();
      await db.images.clear();
      await db.assets.clear();
      await db.syncQueue.clear();
      await db.settings.put({ ...DEFAULT_SETTINGS, updatedAt: Date.now() });
    }
  );
  markInitialized();
}

export async function getStorageStats(): Promise<StorageStats> {
  const [bookmarkCount, imageCount, assetCount, collectionCount, images, assets] =
    await Promise.all([
      db.bookmarks.count(),
      db.images.count(),
      db.assets.count(),
      db.collections.count(),
      db.images.toArray(),
      db.assets.toArray(),
    ]);

  const seen = new Set<string>();
  let estimatedImageBytes = 0;
  for (const img of images) {
    seen.add(img.id);
    estimatedImageBytes += (img.sizeBytes || 0) + (img.thumbnailBlob?.size || 0);
  }
  for (const asset of assets) {
    if (!seen.has(asset.id)) {
      estimatedImageBytes += asset.fileSize || 0;
    }
  }

  let totalUsedBytes: number | null = null;
  let totalQuotaBytes: number | null = null;

  if (typeof navigator !== 'undefined' && navigator.storage?.estimate) {
    try {
      const est = await navigator.storage.estimate();
      totalUsedBytes = est.usage ?? null;
      totalQuotaBytes = est.quota ?? null;
    } catch {
      // Storage estimate not supported
    }
  }

  return {
    bookmarkCount,
    imageCount: Math.max(imageCount, assetCount),
    collectionCount,
    estimatedImageBytes,
    totalUsedBytes,
    totalQuotaBytes,
  };
}
