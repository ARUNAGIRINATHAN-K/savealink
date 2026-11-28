import { SupabaseClient } from '@supabase/supabase-js';
import { db } from '../database/db';
import { getAssetById, updateAssetBookmarkId } from '../repositories/assetRepository';
import { AssetRecord, Bookmark, ImageRecord } from '../types';
import { getSupabaseClient } from '../utils/supabase';
import {
  getAssetDownloadBlob,
  uploadAssetToCloudAndCache,
} from './assetService';
import { createBookmark } from './bookmarkService';
import { isOnline } from './syncService';

export async function uploadImageToLibrary(
  params: {
    file: File;
    title?: string;
    description?: string;
    collectionId?: string | null;
    tags?: string[];
    notes?: string;
    isFavorite?: boolean;
  },
  client?: SupabaseClient | null
): Promise<{ bookmark: Bookmark; image: ImageRecord; asset: AssetRecord }> {
  const { asset, imageRecord } = await uploadAssetToCloudAndCache(
    {
      file: params.file,
      fileName: params.file.name,
      bucket: 'library-images',
      assetType: 'library-image',
      collectionId: params.collectionId ?? null,
    },
    client
  );

  const fallbackName = params.file.name.replace(/\.[^/.]+$/, '').replace(/[-_]+/g, ' ');
  const bookmark = await createBookmark(
    {
      url: `savealink-image://${asset.id}`,
      title: params.title?.trim() || fallbackName || 'Uploaded Image',
      description: params.description ?? '',
      thumbnailUrl: asset.thumbnailUrl || asset.publicUrl || '',
      category: 'image',
      kind: 'image',
      collectionId: params.collectionId ?? null,
      tags: params.tags ?? [],
      notes: params.notes ?? '',
      isFavorite: params.isFavorite ?? false,
      imageId: asset.id,
      sourceInfo: `Uploaded file (${params.file.name})`,
    },
    client
  );

  await db.images.update(asset.id, { bookmarkId: bookmark.id });
  await db.assets.update(asset.id, { bookmarkId: bookmark.id, updatedAt: Date.now() });

  const sb = client ?? getSupabaseClient();
  if (sb && isOnline() && asset.storagePath) {
    try {
      await updateAssetBookmarkId(asset.id, bookmark.id, sb);
    } catch {
      // Non-fatal: bookmark already references image_id
    }
  }

  return {
    bookmark,
    image: { ...imageRecord, bookmarkId: bookmark.id },
    asset: { ...asset, bookmarkId: bookmark.id },
  };
}

export async function uploadCollectionCoverImage(
  file: File,
  collectionId?: string | null,
  client?: SupabaseClient | null
): Promise<AssetRecord> {
  const { asset } = await uploadAssetToCloudAndCache(
    {
      file,
      fileName: file.name,
      bucket: 'collection-covers',
      assetType: 'collection-cover',
      collectionId: collectionId ?? null,
    },
    client
  );
  return asset;
}

export async function getImageBlobUrl(
  imageId: string,
  preferThumbnail = true,
  client?: SupabaseClient | null
): Promise<{ url: string | null; isObjectUrl: boolean }> {
  const record = await db.images.get(imageId);
  if (record) {
    const blob = preferThumbnail && record.thumbnailBlob ? record.thumbnailBlob : record.blob;
    if (blob && typeof URL !== 'undefined' && URL.createObjectURL) {
      return { url: URL.createObjectURL(blob), isObjectUrl: true };
    }
    const cachedRemote = preferThumbnail
      ? record.thumbnailUrl || record.publicUrl
      : record.publicUrl || record.thumbnailUrl;
    if (cachedRemote) {
      return { url: cachedRemote, isObjectUrl: false };
    }
  }

  const cachedAsset = await db.assets.get(imageId);
  if (cachedAsset) {
    const remote = preferThumbnail
      ? cachedAsset.thumbnailUrl || cachedAsset.publicUrl
      : cachedAsset.publicUrl || cachedAsset.thumbnailUrl;
    if (remote) {
      return { url: remote, isObjectUrl: false };
    }
  }

  const sb = client ?? getSupabaseClient();
  if (sb && isOnline()) {
    try {
      const asset = await getAssetById(imageId, sb);
      if (asset) {
        await db.assets.put(asset);
        const remote = preferThumbnail
          ? asset.thumbnailUrl || asset.publicUrl
          : asset.publicUrl || asset.thumbnailUrl;
        if (remote) {
          return { url: remote, isObjectUrl: false };
        }
      }
    } catch {
      // Fallback gracefully
    }
  }

  return { url: null, isObjectUrl: false };
}

export async function getImageRecord(imageId: string): Promise<ImageRecord | undefined> {
  return db.images.get(imageId);
}

export async function downloadUploadedImage(
  imageId: string,
  fallbackName = 'image',
  client?: SupabaseClient | null
): Promise<boolean> {
  const downloaded = await getAssetDownloadBlob(imageId, client);
  if (!downloaded) return false;

  const objectUrl = URL.createObjectURL(downloaded.blob);
  const link = document.createElement('a');
  link.href = objectUrl;
  link.download = downloaded.fileName || fallbackName;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(objectUrl);
  return true;
}
