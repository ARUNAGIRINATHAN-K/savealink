import { Bookmark, Collection, ExportPayload } from '../types';
import { isSafeHttpUrl, validateAndNormalizeUrl } from './url';

export const ALLOWED_IMAGE_MIME_TYPES = new Set([
  'image/jpeg',
  'image/jpg',
  'image/png',
  'image/webp',
  'image/gif',
]);

export const MAX_IMAGE_FILE_BYTES = 12 * 1024 * 1024; // 12 MB per uploaded image

const SAFE_IMAGE_DATA_URL_RE = /^data:image\/(jpeg|jpg|png|webp|gif);base64,[A-Za-z0-9+/=]+$/i;

export interface FileValidationResult {
  valid: boolean;
  error?: string;
}

export function validateImageFile(file: { type: string; size: number; name: string }): FileValidationResult {
  const type = file.type.toLowerCase();
  const extMatch = /\.(jpe?g|png|webp|gif)$/i.test(file.name);
  if (!ALLOWED_IMAGE_MIME_TYPES.has(type) && !extMatch) {
    return {
      valid: false,
      error: 'Unsupported image format. Please use JPG, JPEG, PNG, WebP, or GIF.',
    };
  }
  if (file.size <= 0) {
    return {
      valid: false,
      error: 'The selected image file appears to be empty.',
    };
  }
  if (file.size > MAX_IMAGE_FILE_BYTES) {
    return {
      valid: false,
      error: 'Image exceeds the 12 MB browser storage limit per file. Please choose a smaller image.',
    };
  }
  return { valid: true };
}

export function sanitizeTextInput(value: string, maxLength = 5000): string {
  return value.replace(/\u0000/g, '').trim().slice(0, maxLength);
}

export function parseTagsInput(raw: string): string[] {
  const seen = new Set<string>();
  const result: string[] = [];
  for (const part of raw.split(',')) {
    const cleaned = part.trim().replace(/^#+/, '').toLowerCase();
    if (cleaned && !seen.has(cleaned)) {
      seen.add(cleaned);
      result.push(cleaned);
    }
  }
  return result;
}

export interface ImportValidationResult {
  valid: boolean;
  payload?: ExportPayload;
  error?: string;
}

export function validateImportPayload(raw: unknown): ImportValidationResult {
  if (!raw || typeof raw !== 'object') {
    return { valid: false, error: 'Invalid backup file: expected a JSON object.' };
  }

  const obj = raw as Record<string, unknown>;
  if (!Array.isArray(obj.bookmarks)) {
    return { valid: false, error: 'Invalid backup format: missing "bookmarks" array.' };
  }
  if (!Array.isArray(obj.collections)) {
    return { valid: false, error: 'Invalid backup format: missing "collections" array.' };
  }

  const sanitizedBookmarks: Bookmark[] = [];
  for (let i = 0; i < obj.bookmarks.length; i++) {
    const item = obj.bookmarks[i] as Record<string, unknown>;
    if (!item || typeof item !== 'object') {
      return { valid: false, error: `Bookmark entry at index ${i} is malformed.` };
    }
    if (typeof item.id !== 'string' || typeof item.title !== 'string' || typeof item.url !== 'string') {
      return { valid: false, error: `Bookmark at index ${i} is missing required id, title, or url.` };
    }
    const isInternalImage = item.url.startsWith('savealink-image://');
    if (!isInternalImage && !isSafeHttpUrl(item.url)) {
      return { valid: false, error: `Bookmark "${item.title}" contains an unsafe or invalid URL.` };
    }

    const normCheck = isInternalImage ? null : validateAndNormalizeUrl(item.url);
    const normalizedUrl =
      normCheck?.valid
        ? normCheck.normalizedUrl
        : typeof item.normalizedUrl === 'string'
          ? item.normalizedUrl
          : item.url.toLowerCase();

    sanitizedBookmarks.push({
      id: item.id,
      title: sanitizeTextInput(item.title, 400),
      url: item.url,
      normalizedUrl,
      domain:
        typeof item.domain === 'string' && item.domain
          ? item.domain
          : normCheck?.domain ?? '',
      description: typeof item.description === 'string' ? sanitizeTextInput(item.description, 2000) : '',
      thumbnailUrl:
        typeof item.thumbnailUrl === 'string' && isSafeHttpUrl(item.thumbnailUrl)
          ? item.thumbnailUrl
          : '',
      faviconUrl:
        typeof item.faviconUrl === 'string' && isSafeHttpUrl(item.faviconUrl)
          ? item.faviconUrl
          : '',
      category: typeof item.category === 'string' ? (item.category as Bookmark['category']) : 'website',
      kind: item.kind === 'image' ? 'image' : 'link',
      collectionId: typeof item.collectionId === 'string' ? item.collectionId : null,
      tags: Array.isArray(item.tags)
        ? item.tags.filter((t): t is string => typeof t === 'string').map((t) => t.trim().toLowerCase()).filter(Boolean)
        : [],
      notes: typeof item.notes === 'string' ? sanitizeTextInput(item.notes, 8000) : '',
      isFavorite: Boolean(item.isFavorite),
      imageId: typeof item.imageId === 'string' ? item.imageId : null,
      sourceInfo: typeof item.sourceInfo === 'string' ? item.sourceInfo : undefined,
      createdAt: typeof item.createdAt === 'number' ? item.createdAt : Date.now(),
      updatedAt: typeof item.updatedAt === 'number' ? item.updatedAt : Date.now(),
      deletedAt: typeof item.deletedAt === 'number' ? item.deletedAt : null,
    });
  }

  const sanitizedCollections: Collection[] = [];
  for (let i = 0; i < obj.collections.length; i++) {
    const col = obj.collections[i] as Record<string, unknown>;
    if (!col || typeof col !== 'object' || typeof col.id !== 'string' || typeof col.name !== 'string') {
      return { valid: false, error: `Collection at index ${i} is malformed.` };
    }
    sanitizedCollections.push({
      id: col.id,
      name: sanitizeTextInput(col.name, 120),
      description: typeof col.description === 'string' ? sanitizeTextInput(col.description, 1000) : '',
      coverImage:
        typeof col.coverImage === 'string' && isSafeHttpUrl(col.coverImage) ? col.coverImage : '',
      color: typeof col.color === 'string' ? col.color : '#4F46E5',
      isDefault: Boolean(col.isDefault),
      createdAt: typeof col.createdAt === 'number' ? col.createdAt : Date.now(),
      updatedAt: typeof col.updatedAt === 'number' ? col.updatedAt : Date.now(),
    });
  }

  let safeEmbeddedImages: ExportPayload['embeddedImages'];
  if (Array.isArray(obj.embeddedImages)) {
    safeEmbeddedImages = obj.embeddedImages.filter(
      (img): img is NonNullable<ExportPayload['embeddedImages']>[number] =>
        Boolean(img) &&
        typeof img === 'object' &&
        typeof (img as Record<string, unknown>).id === 'string' &&
        typeof (img as Record<string, unknown>).fileName === 'string' &&
        typeof (img as Record<string, unknown>).dataUrl === 'string' &&
        SAFE_IMAGE_DATA_URL_RE.test((img as Record<string, unknown>).dataUrl as string)
    );
  }

  return {
    valid: true,
    payload: {
      app: 'savealink',
      version: typeof obj.version === 'string' ? obj.version : '1.0.0',
      exportedAt: typeof obj.exportedAt === 'number' ? obj.exportedAt : Date.now(),
      bookmarks: sanitizedBookmarks,
      collections: sanitizedCollections,
      tags: Array.isArray(obj.tags) ? (obj.tags as ExportPayload['tags']) : [],
      bookmarkTags: Array.isArray(obj.bookmarkTags)
        ? (obj.bookmarkTags as ExportPayload['bookmarkTags'])
        : [],
      embeddedImages: safeEmbeddedImages,
    },
  };
}
