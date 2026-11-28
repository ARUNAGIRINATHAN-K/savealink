import { SupabaseClient } from '@supabase/supabase-js';
import JSZip from 'jszip';
import { listAssets } from '../repositories/assetRepository';
import { listBookmarks, upsertBookmarkWithTags } from '../repositories/bookmarkRepository';
import { listCollections, upsertCollection } from '../repositories/collectionRepository';
import { formatSupabaseError, requireSupabaseClient } from '../repositories/repositoryUtils';
import { listTags } from '../repositories/tagRepository';
import {
  Bookmark,
  BookmarkTag,
  Collection,
  ExportPayload,
  StorageStats,
} from '../types';
import { APP_VERSION, DEFAULT_SETTINGS } from '../utils/constants';
import { generateUuid, isUuid } from '../utils/format';
import { validateImportPayload } from '../utils/validation';
import { deleteAssetCompletely, getAssetDownloadBlob, uploadAssetToCloud } from './assetService';
import {
  fetchWorkspaceSettingsFromCloud,
  markSyncSuccess,
  syncWorkspaceSettingsToCloud,
} from './syncService';

export { APP_VERSION };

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
  const sb = requireSupabaseClient(client);
  const [bookmarks, collections, tags, settings, assets] = await Promise.all([
    listBookmarks(undefined, sb),
    listCollections(sb),
    listTags(sb),
    fetchWorkspaceSettingsFromCloud(sb),
    options?.includeUploadedImages ? listAssets(sb) : Promise.resolve([]),
  ]);

  const tagByName = new Map(tags.map((t) => [t.name.toLowerCase(), t]));
  const bookmarkTags: BookmarkTag[] = [];
  for (const bm of bookmarks) {
    for (const tagName of bm.tags) {
      const tagRec = tagByName.get(tagName.toLowerCase());
      if (tagRec) {
        bookmarkTags.push({
          id: `${bm.id}__${tagRec.id}`,
          bookmarkId: bm.id,
          tagId: tagRec.id,
        });
      }
    }
  }

  let embeddedImages: ExportPayload['embeddedImages'];
  if (options?.includeUploadedImages) {
    embeddedImages = [];
    for (const asset of assets) {
      const downloaded = await getAssetDownloadBlob(asset.id, sb);
      if (downloaded) {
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
    settings: settings ?? DEFAULT_SETTINGS,
    embeddedImages,
  };
}

export async function exportImagesArchiveZip(
  client?: SupabaseClient | null
): Promise<{ blob: Blob; count: number }> {
  const sb = requireSupabaseClient(client);
  const [assets, bookmarks] = await Promise.all([listAssets(sb), listBookmarks(undefined, sb)]);

  const activeImageBookmarks = bookmarks.filter((b) => b.kind === 'image' && b.deletedAt === null);
  const zip = new JSZip();
  const manifest: Array<Record<string, unknown>> = [];

  for (const asset of assets) {
    const downloaded = await getAssetDownloadBlob(asset.id, sb);
    if (downloaded) {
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
        exportedAt: Date.now(),
        uploadedImageCount: manifest.length,
        totalImageBookmarks: activeImageBookmarks.length,
        uploadedFiles: manifest,
        imageBookmarks: activeImageBookmarks.map((b) => ({
          id: b.id,
          title: b.title,
          url: b.url,
          imageId: b.imageId,
          tags: b.tags,
          notes: b.notes,
          createdAt: b.createdAt,
        })),
      },
      null,
      2
    )
  );

  const blob = await zip.generateAsync({ type: 'blob' });
  return { blob, count: manifest.length + activeImageBookmarks.length };
}

export async function clearAllCloudData(client?: SupabaseClient | null): Promise<void> {
  const sb = requireSupabaseClient(client);
  const assets = await listAssets(sb);

  for (const asset of assets) {
    try {
      await deleteAssetCompletely(asset.id, sb);
    } catch {
      // Best-effort storage cleanup
    }
  }

  const tables = ['bookmarks', 'assets', 'collections', 'tags'] as const;
  for (const tbl of tables) {
    const { error } = await sb.from(tbl).delete().neq('id', '00000000-0000-0000-0000-000000000000');
    if (error) {
      throw formatSupabaseError(error, `Failed to clear ${tbl} from cloud.`);
    }
  }

  await syncWorkspaceSettingsToCloud({ ...DEFAULT_SETTINGS, updatedAt: Date.now() }, sb);
  markSyncSuccess();
}

export async function importLibraryJson(
  rawPayload: unknown,
  mode: 'merge' | 'replace',
  client?: SupabaseClient | null
): Promise<{
  bookmarksAdded: number;
  bookmarksSkippedDuplicates: number;
  collectionsImported: number;
  imagesRestored: number;
}> {
  const validation = validateImportPayload(rawPayload);
  if (!validation.valid || !validation.payload) {
    throw new Error(validation.error ?? 'Invalid backup file.');
  }

  const sb = requireSupabaseClient(client);
  const payload = validation.payload;

  if (mode === 'replace') {
    await clearAllCloudData(sb);
  }

  const existingBookmarks = mode === 'merge' ? await listBookmarks(undefined, sb) : [];
  const existingUrls = new Set(existingBookmarks.map((b) => b.normalizedUrl));

  let collectionsImported = 0;
  const collectionIdMap = new Map<string, string>();
  const existingCollections = await listCollections(sb);
  const existingCollectionNames = new Map(
    existingCollections.map((c) => [c.name.toLowerCase(), c.id])
  );

  for (const col of payload.collections) {
    const existingByName = existingCollectionNames.get(col.name.toLowerCase());
    if (mode === 'merge' && existingByName) {
      collectionIdMap.set(col.id, existingByName);
      continue;
    }

    const nextId = isUuid(col.id) ? col.id : generateUuid();
    collectionIdMap.set(col.id, nextId);
    const colToSave: Collection = {
      ...col,
      id: nextId,
      sortOrder: col.sortOrder ?? collectionsImported,
    };
    await upsertCollection(colToSave, sb);
    collectionsImported++;
  }

  let imagesRestored = 0;
  const imageIdMap = new Map<string, string>();
  const uploadedAssetMap = new Map<string, { publicUrl?: string; thumbnailUrl?: string }>();

  if (payload.embeddedImages && payload.embeddedImages.length > 0) {
    for (const emb of payload.embeddedImages) {
      try {
        const blob = await dataUrlToBlob(emb.dataUrl);
        const { asset } = await uploadAssetToCloud(
          {
            file: blob,
            fileName: emb.fileName,
            bucket: 'library-images',
            assetType: 'library-image',
          },
          sb
        );
        imageIdMap.set(emb.id, asset.id);
        uploadedAssetMap.set(emb.id, {
          publicUrl: asset.publicUrl,
          thumbnailUrl: asset.thumbnailUrl,
        });
        imagesRestored++;
      } catch {
        // Skip invalid embedded image
      }
    }
  }

  let bookmarksAdded = 0;
  let bookmarksSkippedDuplicates = 0;

  for (const bm of payload.bookmarks) {
    if (mode === 'merge' && existingUrls.has(bm.normalizedUrl)) {
      bookmarksSkippedDuplicates++;
      continue;
    }

    const mappedCollectionId = bm.collectionId
      ? collectionIdMap.get(bm.collectionId) ?? (isUuid(bm.collectionId) ? bm.collectionId : null)
      : null;
    const mappedImageId = bm.imageId
      ? imageIdMap.get(bm.imageId) ?? (isUuid(bm.imageId) ? bm.imageId : null)
      : null;
    const uploadedUrls = bm.imageId ? uploadedAssetMap.get(bm.imageId) : undefined;

    const safeBookmark: Bookmark = {
      ...bm,
      id: isUuid(bm.id) ? bm.id : generateUuid(),
      url: mappedImageId && bm.kind === 'image' ? `savealink-image://${mappedImageId}` : bm.url,
      collectionId: mappedCollectionId,
      imageId: mappedImageId,
      thumbnailUrl: uploadedUrls?.thumbnailUrl || uploadedUrls?.publicUrl || bm.thumbnailUrl,
    };

    await upsertBookmarkWithTags(safeBookmark, sb);
    existingUrls.add(safeBookmark.normalizedUrl);
    bookmarksAdded++;
  }

  markSyncSuccess();
  return {
    bookmarksAdded,
    bookmarksSkippedDuplicates,
    collectionsImported,
    imagesRestored,
  };
}

export async function getStorageStats(client?: SupabaseClient | null): Promise<StorageStats> {
  const sb = requireSupabaseClient(client);
  const [bookmarks, collections, assets] = await Promise.all([
    listBookmarks(undefined, sb),
    listCollections(sb),
    listAssets(sb),
  ]);

  let estimatedImageBytes = 0;
  for (const asset of assets) {
    estimatedImageBytes += asset.fileSize || 0;
  }

  return {
    bookmarkCount: bookmarks.length,
    imageCount: assets.length,
    collectionCount: collections.length,
    estimatedImageBytes,
    totalUsedBytes: estimatedImageBytes,
    totalQuotaBytes: null,
  };
}
