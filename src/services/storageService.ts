import { SupabaseClient } from '@supabase/supabase-js';
import { getStoragePublicUrl } from '../repositories/assetRepository';
import { formatSupabaseError, requireSupabaseClient } from '../repositories/repositoryUtils';
import { generateUuid } from '../utils/format';
import { MAX_IMAGE_FILE_BYTES, validateImageFile } from '../utils/validation';

export type StorageBucketName =
  | 'bookmark-images'
  | 'library-images'
  | 'thumbnails'
  | 'collection-covers';

const MIME_TO_EXT: Record<string, string> = {
  'image/jpeg': 'jpg',
  'image/jpg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
  'image/gif': 'gif',
};

/**
 * Inspects leading magic bytes of an image Blob/File so extension spoofing is rejected.
 */
export async function detectImageMimeFromBytes(blob: Blob): Promise<string | null> {
  if (typeof blob.slice !== 'function') return null;
  const header = new Uint8Array(await blob.slice(0, 12).arrayBuffer());
  if (header.length < 4) return null;

  // JPEG: FF D8 FF
  if (header[0] === 0xff && header[1] === 0xd8 && header[2] === 0xff) {
    return 'image/jpeg';
  }
  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (
    header[0] === 0x89 &&
    header[1] === 0x50 &&
    header[2] === 0x4e &&
    header[3] === 0x47
  ) {
    return 'image/png';
  }
  // GIF: GIF87a or GIF89a
  if (header[0] === 0x47 && header[1] === 0x49 && header[2] === 0x46 && header[3] === 0x38) {
    return 'image/gif';
  }
  // WebP: RIFF....WEBP
  if (
    header.length >= 12 &&
    header[0] === 0x52 &&
    header[1] === 0x49 &&
    header[2] === 0x46 &&
    header[3] === 0x46 &&
    header[8] === 0x57 &&
    header[9] === 0x45 &&
    header[10] === 0x42 &&
    header[11] === 0x50
  ) {
    return 'image/webp';
  }

  return null;
}

export async function validateImageUploadStrict(file: {
  type: string;
  size: number;
  name: string;
  slice?: Blob['slice'];
}): Promise<{ valid: boolean; mimeType: string; extension: string; error?: string }> {
  const basic = validateImageFile(file);
  if (!basic.valid) {
    return { valid: false, mimeType: '', extension: '', error: basic.error };
  }

  if (file.size > MAX_IMAGE_FILE_BYTES) {
    return {
      valid: false,
      mimeType: '',
      extension: '',
      error: 'Image exceeds the 12 MB limit per file.',
    };
  }

  let detectedMime: string | null = null;
  if (typeof file.slice === 'function') {
    try {
      detectedMime = await detectImageMimeFromBytes(file as unknown as Blob);
    } catch {
      detectedMime = null;
    }
  }

  const declaredMime = file.type.toLowerCase();
  const resolvedMime = detectedMime || declaredMime;

  if (!MIME_TO_EXT[resolvedMime]) {
    return {
      valid: false,
      mimeType: '',
      extension: '',
      error: 'Invalid image file signature. Supported formats: JPG, PNG, WebP, GIF.',
    };
  }

  return {
    valid: true,
    mimeType: resolvedMime === 'image/jpg' ? 'image/jpeg' : resolvedMime,
    extension: MIME_TO_EXT[resolvedMime],
  };
}

export function buildStoragePath(
  assetId: string,
  variant: 'original' | 'thumbnail',
  extension: string,
  now = new Date()
): string {
  const yyyy = String(now.getUTCFullYear());
  const mm = String(now.getUTCMonth() + 1).padStart(2, '0');
  return `${yyyy}/${mm}/${assetId}-${variant}.${extension}`;
}

export interface UploadImageToStorageResult {
  assetId: string;
  bucket: StorageBucketName;
  storagePath: string;
  publicUrl?: string;
  thumbnailBucket?: StorageBucketName;
  thumbnailPath?: string;
  thumbnailUrl?: string;
}

export async function uploadImageWithThumbnail(
  params: {
    assetId?: string;
    bucket: StorageBucketName;
    file: Blob;
    mimeType: string;
    extension: string;
    thumbnailBlob?: Blob;
  },
  client?: SupabaseClient | null
): Promise<UploadImageToStorageResult> {
  const sb = requireSupabaseClient(client);
  const assetId = params.assetId ?? generateUuid();
  const storagePath = buildStoragePath(assetId, 'original', params.extension);

  const { error: uploadErr } = await sb.storage.from(params.bucket).upload(storagePath, params.file, {
    contentType: params.mimeType,
    upsert: false,
  });

  if (uploadErr) {
    throw formatSupabaseError(uploadErr, 'Failed to upload image to cloud storage.');
  }

  const publicUrl = getStoragePublicUrl(sb, params.bucket, storagePath);
  let thumbnailBucket: StorageBucketName | undefined;
  let thumbnailPath: string | undefined;
  let thumbnailUrl: string | undefined;

  if (params.thumbnailBlob) {
    const thumbExt = params.thumbnailBlob.type === 'image/webp' ? 'webp' : 'jpg';
    const candidateThumbPath = buildStoragePath(assetId, 'thumbnail', thumbExt);
    const { error: thumbErr } = await sb.storage
      .from('thumbnails')
      .upload(candidateThumbPath, params.thumbnailBlob, {
        contentType: params.thumbnailBlob.type || 'image/jpeg',
        upsert: false,
      });

    if (!thumbErr) {
      thumbnailBucket = 'thumbnails';
      thumbnailPath = candidateThumbPath;
      thumbnailUrl = getStoragePublicUrl(sb, 'thumbnails', candidateThumbPath);
    }
  }

  return {
    assetId,
    bucket: params.bucket,
    storagePath,
    publicUrl,
    thumbnailBucket,
    thumbnailPath,
    thumbnailUrl,
  };
}

export async function removeStorageObjectSafe(
  bucket: string | null | undefined,
  path: string | null | undefined,
  client?: SupabaseClient | null
): Promise<boolean> {
  if (!bucket || !path) return true;
  const sb = requireSupabaseClient(client);
  const { error } = await sb.storage.from(bucket).remove([path]);
  if (error) {
    if (typeof import.meta !== 'undefined' && (import.meta as { env?: { DEV?: boolean } }).env?.DEV) {
      console.warn('[Savealink Storage] Partial cleanup warning:', bucket, path, error);
    }
    return false;
  }
  return true;
}

export async function downloadStorageBlob(
  bucket: string,
  path: string,
  client?: SupabaseClient | null
): Promise<Blob | null> {
  const sb = requireSupabaseClient(client);
  const { data, error } = await sb.storage.from(bucket).download(path);
  if (error || !data) return null;
  return data;
}

