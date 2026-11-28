import { SupabaseClient } from '@supabase/supabase-js';
import { db } from '../database/db';
import {
  deleteAssetRecord,
  getAssetById,
  upsertAsset,
} from '../repositories/assetRepository';
import { AssetRecord, AssetType, ImageRecord } from '../types';
import { generateUuid } from '../utils/format';
import { getSupabaseClient } from '../utils/supabase';
import {
  downloadStorageBlob,
  removeStorageObjectSafe,
  StorageBucketName,
  uploadImageWithThumbnail,
  validateImageUploadStrict,
} from './storageService';
import { isOnline } from './syncService';

export async function readImageDimensionsAndThumbnail(
  blob: Blob
): Promise<{ width: number; height: number; thumbnailBlob?: Blob }> {
  if (typeof document === 'undefined' || typeof URL === 'undefined' || !URL.createObjectURL) {
    return { width: 0, height: 0 };
  }

  return new Promise((resolve) => {
    const objectUrl = URL.createObjectURL(blob);
    const img = new Image();
    img.onload = () => {
      const width = img.naturalWidth || 0;
      const height = img.naturalHeight || 0;

      try {
        const maxDim = 640;
        const scale = Math.min(1, maxDim / Math.max(width || 1, height || 1));
        const targetW = Math.max(1, Math.round(width * scale));
        const targetH = Math.max(1, Math.round(height * scale));
        const canvas = document.createElement('canvas');
        canvas.width = targetW;
        canvas.height = targetH;
        const ctx = canvas.getContext('2d');
        if (ctx) {
          ctx.drawImage(img, 0, 0, targetW, targetH);
          canvas.toBlob(
            (thumb) => {
              URL.revokeObjectURL(objectUrl);
              resolve({ width, height, thumbnailBlob: thumb ?? undefined });
            },
            'image/jpeg',
            0.82
          );
          return;
        }
      } catch {
        // Canvas conversion unsupported
      }

      URL.revokeObjectURL(objectUrl);
      resolve({ width, height });
    };
    img.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      resolve({ width: 0, height: 0 });
    };
    img.src = objectUrl;
  });
}

export async function uploadAssetToCloudAndCache(
  params: {
    file: File | Blob;
    fileName: string;
    bucket: StorageBucketName;
    assetType: AssetType;
    bookmarkId?: string | null;
    collectionId?: string | null;
  },
  client?: SupabaseClient | null
): Promise<{ asset: AssetRecord; imageRecord: ImageRecord }> {
  const fileCheck = await validateImageUploadStrict({
    type: params.file.type,
    size: params.file.size,
    name: params.fileName,
    slice: params.file.slice?.bind(params.file),
  });

  if (!fileCheck.valid) {
    throw new Error(fileCheck.error ?? 'Invalid image file.');
  }

  const { width, height, thumbnailBlob } = await readImageDimensionsAndThumbnail(params.file);
  const assetId = generateUuid();
  const now = Date.now();
  const sb = client ?? getSupabaseClient();

  let bucket: string = params.bucket;
  let storagePath = '';
  let thumbnailBucket: string | null = null;
  let thumbnailPath: string | null = null;
  let publicUrl: string | undefined;
  let thumbnailUrl: string | undefined;

  if (sb && isOnline()) {
    const uploaded = await uploadImageWithThumbnail(
      {
        assetId,
        bucket: params.bucket,
        file: params.file,
        mimeType: fileCheck.mimeType,
        extension: fileCheck.extension,
        thumbnailBlob,
      },
      sb
    );

    bucket = uploaded.bucket;
    storagePath = uploaded.storagePath;
    thumbnailBucket = uploaded.thumbnailBucket ?? null;
    thumbnailPath = uploaded.thumbnailPath ?? null;
    publicUrl = uploaded.publicUrl;
    thumbnailUrl = uploaded.thumbnailUrl;

    const assetRow: AssetRecord = {
      id: assetId,
      bookmarkId: params.bookmarkId ?? null,
      collectionId: params.collectionId ?? null,
      bucket,
      storagePath,
      thumbnailBucket,
      thumbnailPath,
      originalFileName: params.fileName,
      mimeType: fileCheck.mimeType,
      fileSize: params.file.size,
      width: width || null,
      height: height || null,
      assetType: params.assetType,
      publicUrl,
      thumbnailUrl,
      createdAt: now,
      updatedAt: now,
    };

    try {
      const savedAsset = await upsertAsset(assetRow, sb);
      await db.assets.put(savedAsset);

      const imageRecord: ImageRecord = {
        id: assetId,
        bookmarkId: params.bookmarkId ?? null,
        fileName: params.fileName,
        mimeType: fileCheck.mimeType,
        sizeBytes: params.file.size,
        width,
        height,
        blob: params.file,
        thumbnailBlob,
        bucket,
        storagePath,
        thumbnailBucket: thumbnailBucket ?? undefined,
        thumbnailPath: thumbnailPath ?? undefined,
        publicUrl: savedAsset.publicUrl,
        thumbnailUrl: savedAsset.thumbnailUrl,
        createdAt: now,
      };
      await db.images.put(imageRecord);

      return { asset: savedAsset, imageRecord };
    } catch (err) {
      // Clean up orphaned storage objects if DB metadata insert failed
      await removeStorageObjectSafe(bucket, storagePath, sb);
      if (thumbnailBucket && thumbnailPath) {
        await removeStorageObjectSafe(thumbnailBucket, thumbnailPath, sb);
      }
      throw err;
    }
  }

  // Local-only fallback when offline or Supabase unconfigured
  const localAsset: AssetRecord = {
    id: assetId,
    bookmarkId: params.bookmarkId ?? null,
    collectionId: params.collectionId ?? null,
    bucket,
    storagePath: '',
    thumbnailBucket: null,
    thumbnailPath: null,
    originalFileName: params.fileName,
    mimeType: fileCheck.mimeType,
    fileSize: params.file.size,
    width: width || null,
    height: height || null,
    assetType: params.assetType,
    createdAt: now,
    updatedAt: now,
  };

  const imageRecord: ImageRecord = {
    id: assetId,
    bookmarkId: params.bookmarkId ?? null,
    fileName: params.fileName,
    mimeType: fileCheck.mimeType,
    sizeBytes: params.file.size,
    width,
    height,
    blob: params.file,
    thumbnailBlob,
    createdAt: now,
  };

  await db.images.put(imageRecord);
  await db.assets.put(localAsset);
  return { asset: localAsset, imageRecord };
}

export async function deleteAssetCompletely(
  assetId: string,
  client?: SupabaseClient | null
): Promise<void> {
  const sb = client ?? getSupabaseClient();
  let asset = await db.assets.get(assetId);

  if (!asset && sb && isOnline()) {
    asset = (await getAssetById(assetId, sb)) ?? undefined;
  }

  if (sb && isOnline() && asset) {
    if (asset.storagePath) {
      await removeStorageObjectSafe(asset.bucket, asset.storagePath, sb);
    }
    if (asset.thumbnailBucket && asset.thumbnailPath) {
      await removeStorageObjectSafe(asset.thumbnailBucket, asset.thumbnailPath, sb);
    }
    await deleteAssetRecord(assetId, sb);
  } else if (sb && isOnline()) {
    await deleteAssetRecord(assetId, sb);
  }

  await db.assets.delete(assetId);
  await db.images.delete(assetId);
}

export async function getAssetDownloadBlob(
  imageId: string,
  client?: SupabaseClient | null
): Promise<{ blob: Blob; fileName: string } | null> {
  const localImg = await db.images.get(imageId);
  if (localImg?.blob) {
    return { blob: localImg.blob, fileName: localImg.fileName };
  }

  const sb = client ?? getSupabaseClient();
  if (!sb || !isOnline()) return null;

  let asset = await db.assets.get(imageId);
  if (!asset) {
    asset = (await getAssetById(imageId, sb)) ?? undefined;
    if (asset) await db.assets.put(asset);
  }

  if (!asset?.storagePath) return null;

  const blob = await downloadStorageBlob(asset.bucket, asset.storagePath, sb);
  if (!blob) return null;

  // Cache locally for faster subsequent access
  await db.images.put({
    id: asset.id,
    bookmarkId: asset.bookmarkId,
    fileName: asset.originalFileName,
    mimeType: asset.mimeType,
    sizeBytes: asset.fileSize,
    width: asset.width ?? 0,
    height: asset.height ?? 0,
    blob,
    bucket: asset.bucket,
    storagePath: asset.storagePath,
    thumbnailBucket: asset.thumbnailBucket ?? undefined,
    thumbnailPath: asset.thumbnailPath ?? undefined,
    publicUrl: asset.publicUrl,
    thumbnailUrl: asset.thumbnailUrl,
    createdAt: asset.createdAt,
  });

  return { blob, fileName: asset.originalFileName };
}

