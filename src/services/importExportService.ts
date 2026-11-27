import JSZip from 'jszip';
import { db } from '../database/db';
import { DEFAULT_SETTINGS, markInitialized } from '../database/migrations';
import {
  Bookmark,
  BookmarkTag,
  ExportPayload,
  ImageRecord,
  StorageStats,
  TagRecord,
} from '../types';
import { validateImportPayload } from '../utils/validation';

export const APP_VERSION = '1.0.0';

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

export async function exportLibraryJson(options?: {
  includeUploadedImages?: boolean;
}): Promise<ExportPayload> {
  const [bookmarks, collections, tags, bookmarkTags, settings, images] = await Promise.all([
    db.bookmarks.toArray(),
    db.collections.toArray(),
    db.tags.toArray(),
    db.bookmarkTags.toArray(),
    db.settings.get('app-settings'),
    options?.includeUploadedImages ? db.images.toArray() : Promise.resolve([]),
  ]);

  let embeddedImages: ExportPayload['embeddedImages'];
  if (options?.includeUploadedImages && images.length > 0) {
    embeddedImages = [];
    for (const img of images) {
      if (img.blob) {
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

export async function exportImagesArchiveZip(): Promise<{ blob: Blob; count: number }> {
  const images = await db.images.toArray();
  const bookmarks = await db.bookmarks.filter((b) => b.kind === 'image' && b.deletedAt === null).toArray();

  const zip = new JSZip();
  const manifest: Array<Record<string, unknown>> = [];

  for (const img of images) {
    if (img.blob) {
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
  return { blob, count: images.length + bookmarks.length };
}

export interface ImportSummary {
  bookmarksAdded: number;
  bookmarksSkippedDuplicates: number;
  collectionsImported: number;
  imagesRestored: number;
}

export async function importLibraryJson(
  rawJson: unknown,
  mode: 'merge' | 'replace'
): Promise<ImportSummary> {
  const validation = validateImportPayload(rawJson);
  if (!validation.valid || !validation.payload) {
    throw new Error(validation.error ?? 'Invalid JSON backup file.');
  }

  const payload = validation.payload;
  let bookmarksAdded = 0;
  let bookmarksSkippedDuplicates = 0;
  let collectionsImported = 0;
  let imagesRestored = 0;

  await db.transaction(
    'rw',
    [db.bookmarks, db.collections, db.tags, db.bookmarkTags, db.images],
    async () => {
      if (mode === 'replace') {
        await db.bookmarks.clear();
        await db.collections.clear();
        await db.tags.clear();
        await db.bookmarkTags.clear();
        await db.images.clear();
      }

      const existingCols = await db.collections.toArray();
      const existingColIds = new Set(existingCols.map((c) => c.id));
      for (const col of payload.collections) {
        if (!existingColIds.has(col.id)) {
          await db.collections.put(col);
          existingColIds.add(col.id);
          collectionsImported++;
        }
      }

      if (payload.embeddedImages && payload.embeddedImages.length > 0) {
        for (const emb of payload.embeddedImages) {
          const existingImg = await db.images.get(emb.id);
          if (!existingImg) {
            try {
              const blob = await dataUrlToBlob(emb.dataUrl);
              if (!blob.type.startsWith('image/')) continue;
              const rec: ImageRecord = {
                id: emb.id,
                bookmarkId: null,
                fileName: emb.fileName,
                mimeType: blob.type || emb.mimeType,
                sizeBytes: blob.size || emb.sizeBytes,
                width: emb.width,
                height: emb.height,
                blob,
                createdAt: Date.now(),
              };
              await db.images.put(rec);
              imagesRestored++;
            } catch {
              // Skip invalid embedded image
            }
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
        if (mode === 'merge' && (existingNormUrls.has(bm.normalizedUrl) || existingIds.has(bm.id))) {
          bookmarksSkippedDuplicates++;
          continue;
        }
        const safeBookmark: Bookmark = {
          ...bm,
          collectionId:
            bm.collectionId && existingColIds.has(bm.collectionId) ? bm.collectionId : null,
        };
        await db.bookmarks.put(safeBookmark);
        existingNormUrls.add(safeBookmark.normalizedUrl);
        existingIds.add(safeBookmark.id);
        bookmarksAdded++;

        if (safeBookmark.imageId) {
          await db.images.update(safeBookmark.imageId, { bookmarkId: safeBookmark.id });
        }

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
    }
  );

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
    [db.bookmarks, db.collections, db.tags, db.bookmarkTags, db.images, db.settings],
    async () => {
      await db.bookmarks.clear();
      await db.collections.clear();
      await db.tags.clear();
      await db.bookmarkTags.clear();
      await db.images.clear();
      await db.settings.put({ ...DEFAULT_SETTINGS, updatedAt: Date.now() });
    }
  );
  markInitialized();
}

export async function getStorageStats(): Promise<StorageStats> {
  const [bookmarkCount, imageCount, collectionCount, images] = await Promise.all([
    db.bookmarks.count(),
    db.images.count(),
    db.collections.count(),
    db.images.toArray(),
  ]);

  const estimatedImageBytes = images.reduce(
    (sum, img) => sum + (img.sizeBytes || 0) + (img.thumbnailBlob?.size || 0),
    0
  );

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
    imageCount,
    collectionCount,
    estimatedImageBytes,
    totalUsedBytes,
    totalQuotaBytes,
  };
}
