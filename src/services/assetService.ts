import { SupabaseClient } from '@supabase/supabase-js';
import {
  deleteAssetRecord,
  getAssetById,
  upsertAsset,
} from '../repositories/assetRepository';
import { requireSupabaseClient } from '../repositories/repositoryUtils';
import { AssetRecord, AssetType, ImageRecord } from '../types';
import { generateUuid } from '../utils/format';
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

export async function uploadAssetToCloud(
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
  if (!isOnline()) {
    throw new Error('Cannot upload images while offline.');
  }
  const sb = requireSupabaseClient(client);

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

  const assetRow: AssetRecord = {
    id: assetId,
    bookmarkId: params.bookmarkId ?? null,
    collectionId: params.collectionId ?? null,
    bucket: uploaded.bucket,
    storagePath: uploaded.storagePath,
    thumbnailBucket: uploaded.thumbnailBucket ?? null,
    thumbnailPath: uploaded.thumbnailPath ?? null,
    originalFileName: params.fileName,
    mimeType: fileCheck.mimeType,
    fileSize: params.file.size,
    width: width || null,
    height: height || null,
    assetType: params.assetType,
    publicUrl: uploaded.publicUrl,
    thumbnailUrl: uploaded.thumbnailUrl,
    createdAt: now,
    updatedAt: now,
  };

  try {
    const savedAsset = await upsertAsset(assetRow, sb);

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
      bucket: uploaded.bucket,
      storagePath: uploaded.storagePath,
      thumbnailBucket: uploaded.thumbnailBucket ?? undefined,
      thumbnailPath: uploaded.thumbnailPath ?? undefined,
      publicUrl: savedAsset.publicUrl,
      thumbnailUrl: savedAsset.thumbnailUrl,
      createdAt: now,
    };

    return { asset: savedAsset, imageRecord };
  } catch (err) {
    await removeStorageObjectSafe(uploaded.bucket, uploaded.storagePath, sb);
    if (uploaded.thumbnailBucket && uploaded.thumbnailPath) {
      await removeStorageObjectSafe(uploaded.thumbnailBucket, uploaded.thumbnailPath, sb);
    }
    throw err;
  }
}

export async function deleteAssetCompletely(
  assetId: string,
  client?: SupabaseClient | null
): Promise<void> {
  const sb = requireSupabaseClient(client);
  const asset = await getAssetById(assetId, sb);

  if (asset) {
    if (asset.storagePath) {
      await removeStorageObjectSafe(asset.bucket, asset.storagePath, sb);
    }
    if (asset.thumbnailBucket && asset.thumbnailPath) {
      await removeStorageObjectSafe(asset.thumbnailBucket, asset.thumbnailPath, sb);
    }
  }

  await deleteAssetRecord(assetId, sb);
}

export async function getAssetDownloadBlob(
  imageId: string,
  client?: SupabaseClient | null
): Promise<{ blob: Blob; fileName: string } | null> {
  const sb = requireSupabaseClient(client);
  const asset = await getAssetById(imageId, sb);
  if (!asset?.storagePath) return null;

  const blob = await downloadStorageBlob(asset.bucket, asset.storagePath, sb);
  if (!blob) return null;

  return { blob, fileName: asset.originalFileName };
}
