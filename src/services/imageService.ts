import { db } from '../database/db';
import { Bookmark, ImageRecord } from '../types';
import { generateId } from '../utils/format';
import { validateImageFile } from '../utils/validation';
import { createBookmark } from './bookmarkService';

async function readImageDimensions(
  blob: Blob
): Promise<{ width: number; height: number; thumbnailBlob?: Blob }> {
  return new Promise((resolve) => {
    const objectUrl = URL.createObjectURL(blob);
    const img = new Image();
    img.onload = () => {
      const width = img.naturalWidth || 0;
      const height = img.naturalHeight || 0;

      // Generate a lightweight WebP/JPEG thumbnail for fast gallery rendering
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
        // Fallback if canvas conversion is unsupported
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

export async function uploadImageToLibrary(params: {
  file: File;
  title?: string;
  description?: string;
  collectionId?: string | null;
  tags?: string[];
  notes?: string;
  isFavorite?: boolean;
}): Promise<{ bookmark: Bookmark; image: ImageRecord }> {
  const validation = validateImageFile(params.file);
  if (!validation.valid) {
    throw new Error(validation.error ?? 'Invalid image file.');
  }

  const { width, height, thumbnailBlob } = await readImageDimensions(params.file);
  const imageId = generateId('img');
  const now = Date.now();

  const imageRecord: ImageRecord = {
    id: imageId,
    bookmarkId: null,
    fileName: params.file.name,
    mimeType: params.file.type || 'image/jpeg',
    sizeBytes: params.file.size,
    width,
    height,
    blob: params.file,
    thumbnailBlob,
    createdAt: now,
  };

  try {
    await db.images.add(imageRecord);
  } catch (err) {
    if (err instanceof DOMException && err.name === 'QuotaExceededError') {
      throw new Error(
        'Browser storage quota exceeded. Export a backup and remove unused images or empty Trash before uploading more.'
      );
    }
    throw err;
  }

  const fallbackName = params.file.name.replace(/\.[^/.]+$/, '').replace(/[-_]+/g, ' ');
  const bookmark = await createBookmark({
    url: `savealink-image://${imageId}`,
    title: params.title?.trim() || fallbackName || 'Uploaded Image',
    description: params.description ?? '',
    thumbnailUrl: '',
    category: 'image',
    kind: 'image',
    collectionId: params.collectionId ?? null,
    tags: params.tags ?? [],
    notes: params.notes ?? '',
    isFavorite: params.isFavorite ?? false,
    imageId,
    sourceInfo: `Uploaded file (${params.file.name})`,
  });

  await db.images.update(imageId, { bookmarkId: bookmark.id });
  return { bookmark, image: { ...imageRecord, bookmarkId: bookmark.id } };
}

export async function getImageBlobUrl(
  imageId: string,
  preferThumbnail = true
): Promise<string | null> {
  const record = await db.images.get(imageId);
  if (!record) return null;
  const blob = preferThumbnail && record.thumbnailBlob ? record.thumbnailBlob : record.blob;
  if (!blob) return null;
  return URL.createObjectURL(blob);
}

export async function getImageRecord(imageId: string): Promise<ImageRecord | undefined> {
  return db.images.get(imageId);
}

export async function downloadUploadedImage(imageId: string, fallbackName = 'image'): Promise<boolean> {
  const record = await db.images.get(imageId);
  if (!record?.blob) return false;
  const objectUrl = URL.createObjectURL(record.blob);
  const link = document.createElement('a');
  link.href = objectUrl;
  link.download = record.fileName || fallbackName;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(objectUrl);
  return true;
}
