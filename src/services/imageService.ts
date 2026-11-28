import { SupabaseClient } from '@supabase/supabase-js';
import { getAssetById, updateAssetBookmarkId } from '../repositories/assetRepository';
import { AssetRecord, Bookmark, ImageRecord } from '../types';
import { getSupabaseClient } from '../utils/supabase';
import { getAssetDownloadBlob, uploadAssetToCloud } from './assetService';
import { createBookmark } from './bookmarkService';

const assetUrlCache = new Map<string, { publicUrl?: string; thumbnailUrl?: string }>();

export function primeAssetUrlCache(assets: AssetRecord[]): void {
  for (const asset of assets) {
    assetUrlCache.set(asset.id, {
      publicUrl: asset.publicUrl,
      thumbnailUrl: asset.thumbnailUrl,
    });
  }
}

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
  const { asset, imageRecord } = await uploadAssetToCloud(
    {
      file: params.file,
      fileName: params.file.name,
      bucket: 'library-images',
      assetType: 'library-image',
      collectionId: params.collectionId ?? null,
    },
    client
  );

  assetUrlCache.set(asset.id, {
    publicUrl: asset.publicUrl,
    thumbnailUrl: asset.thumbnailUrl,
  });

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

  try {
    await updateAssetBookmarkId(asset.id, bookmark.id, client);
  } catch {
    // Non-fatal: bookmark already references image_id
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
  const { asset } = await uploadAssetToCloud(
    {
      file,
      fileName: file.name,
      bucket: 'collection-covers',
      assetType: 'collection-cover',
      collectionId: collectionId ?? null,
    },
    client
  );
  assetUrlCache.set(asset.id, {
    publicUrl: asset.publicUrl,
    thumbnailUrl: asset.thumbnailUrl,
  });
  return asset;
}

export async function getImageBlobUrl(
  imageId: string,
  preferThumbnail = true,
  client?: SupabaseClient | null
): Promise<{ url: string | null; isObjectUrl: boolean }> {
  const cached = assetUrlCache.get(imageId);
  if (cached) {
    const url = preferThumbnail
      ? cached.thumbnailUrl || cached.publicUrl
      : cached.publicUrl || cached.thumbnailUrl;
    if (url) {
      return { url, isObjectUrl: false };
    }
  }

  const sb = client ?? getSupabaseClient();
  if (!sb) {
    return { url: null, isObjectUrl: false };
  }

  try {
    const asset = await getAssetById(imageId, sb);
    if (asset) {
      assetUrlCache.set(asset.id, {
        publicUrl: asset.publicUrl,
        thumbnailUrl: asset.thumbnailUrl,
      });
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

  return { url: null, isObjectUrl: false };
}

export async function downloadUploadedImage(
  imageId: string,
  preferredFileName?: string,
  client?: SupabaseClient | null
): Promise<boolean> {
  const result = await getAssetDownloadBlob(imageId, client);
  if (!result) {
    return false;
  }

  const url = URL.createObjectURL(result.blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = preferredFileName?.trim() || result.fileName || 'savealink-image';
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
  return true;
}
