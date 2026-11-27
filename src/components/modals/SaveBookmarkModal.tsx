import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  Globe,
  Image as ImageIcon,
  Link2,
  Loader2,
  RefreshCw,
  Star,
  Upload,
  X,
} from 'lucide-react';
import { useLibrary } from '../../hooks/useLibrary';
import { useToast } from '../../hooks/useToast';
import { findDuplicateBookmark } from '../../services/bookmarkService';
import { fetchWebsiteMetadata } from '../../services/metadataService';
import { Bookmark, ContentCategory, DuplicateMatch } from '../../types';
import { isSafeHttpUrl, validateAndNormalizeUrl } from '../../utils/url';
import { parseTagsInput, validateImageFile } from '../../utils/validation';

interface SaveBookmarkModalProps {
  open: boolean;
  editingBookmark?: Bookmark | null;
  initialMode?: 'link' | 'upload';
  defaultCollectionId?: string | null;
  defaultCategory?: ContentCategory;
  onClose: () => void;
}

const CATEGORIES: Array<{ value: ContentCategory; label: string }> = [
  { value: 'website', label: 'Website' },
  { value: 'article', label: 'Article' },
  { value: 'video', label: 'Video' },
  { value: 'image', label: 'Image' },
  { value: 'resource', label: 'Resource' },
  { value: 'learning', label: 'Learning' },
  { value: 'inspiration', label: 'Inspiration' },
  { value: 'research', label: 'Research' },
  { value: 'shopping', label: 'Shopping' },
  { value: 'other', label: 'Other' },
];

export function SaveBookmarkModal({
  open,
  editingBookmark,
  initialMode = 'link',
  defaultCollectionId = null,
  defaultCategory,
  onClose,
}: SaveBookmarkModalProps) {
  const { collections, createBookmark, updateBookmark, uploadImage } = useLibrary();
  const { showToast } = useToast();

  const isEditing = Boolean(editingBookmark);
  const [mode, setMode] = useState<'link' | 'upload'>(initialMode);

  const [url, setUrl] = useState('');
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [thumbnailUrl, setThumbnailUrl] = useState('');
  const [faviconUrl, setFaviconUrl] = useState('');
  const [category, setCategory] = useState<ContentCategory>(
    initialMode === 'upload' ? 'image' : defaultCategory ?? 'website'
  );
  const [collectionId, setCollectionId] = useState<string>(defaultCollectionId ?? '');
  const [tagsRaw, setTagsRaw] = useState('');
  const [notes, setNotes] = useState('');
  const [isFavorite, setIsFavorite] = useState(false);

  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [filePreviewUrl, setFilePreviewUrl] = useState<string | null>(null);
  const [dragActive, setDragActive] = useState(false);

  const [fetchingMeta, setFetchingMeta] = useState(false);
  const [metaNotice, setMetaNotice] = useState<{ type: 'info' | 'warning'; text: string } | null>(
    null
  );
  const [duplicate, setDuplicate] = useState<DuplicateMatch | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!open) return;
    if (editingBookmark) {
      setMode('link');
      setUrl(editingBookmark.url);
      setTitle(editingBookmark.title);
      setDescription(editingBookmark.description);
      setThumbnailUrl(editingBookmark.thumbnailUrl);
      setFaviconUrl(editingBookmark.faviconUrl);
      setCategory(editingBookmark.category);
      setCollectionId(editingBookmark.collectionId ?? '');
      setTagsRaw(editingBookmark.tags.join(', '));
      setNotes(editingBookmark.notes);
      setIsFavorite(editingBookmark.isFavorite);
    } else {
      setMode(initialMode);
      setUrl('');
      setTitle('');
      setDescription('');
      setThumbnailUrl('');
      setFaviconUrl('');
      setCategory(initialMode === 'upload' ? 'image' : defaultCategory ?? 'website');
      setCollectionId(defaultCollectionId ?? '');
      setTagsRaw('');
      setNotes('');
      setIsFavorite(false);
    }
    setSelectedFile(null);
    setFilePreviewUrl(null);
    setDragActive(false);
    setMetaNotice(null);
    setDuplicate(null);
    setFormError(null);
    setSubmitting(false);
  }, [open, editingBookmark, initialMode, defaultCollectionId, defaultCategory]);

  useEffect(() => {
    return () => {
      if (filePreviewUrl) URL.revokeObjectURL(filePreviewUrl);
    };
  }, [filePreviewUrl]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;

  const isUploadedImageEdit = Boolean(editingBookmark?.url.startsWith('savealink-image://'));

  const handleCheckAndFetchMetadata = async (rawUrlToCheck: string) => {
    if (!rawUrlToCheck.trim() || isUploadedImageEdit) return;
    const check = validateAndNormalizeUrl(rawUrlToCheck);
    if (!check.valid) {
      setDuplicate(null);
      return;
    }

    const dup = await findDuplicateBookmark(check.sanitizedUrl, editingBookmark?.id);
    setDuplicate(dup);

    setFetchingMeta(true);
    setMetaNotice(null);
    try {
      const meta = await fetchWebsiteMetadata(check.sanitizedUrl);
      setTitle((prev) => (prev.trim() ? prev : meta.title));
      if (meta.description) {
        setDescription((prev) => (prev.trim() ? prev : meta.description));
      }
      if (meta.thumbnailUrl) {
        setThumbnailUrl((prev) => (prev.trim() ? prev : meta.thumbnailUrl));
      }
      if (meta.faviconUrl) {
        setFaviconUrl((prev) => (prev.trim() ? prev : meta.faviconUrl));
      }
      if (!isEditing && !defaultCategory) {
        setCategory(meta.suggestedCategory);
      }

      if (meta.fetchedFromNetwork) {
        setMetaNotice({
          type: 'info',
          text: `Metadata retrieved from ${meta.domain}. You can edit any field below.`,
        });
      } else if (meta.warning) {
        setMetaNotice({
          type: 'warning',
          text: meta.warning,
        });
      }
    } catch (err) {
      setMetaNotice({
        type: 'warning',
        text: err instanceof Error ? err.message : 'Metadata lookup failed; enter details manually.',
      });
    } finally {
      setFetchingMeta(false);
    }
  };

  const handleFileChange = (file: File | null) => {
    if (!file) return;
    const check = validateImageFile(file);
    if (!check.valid) {
      setFormError(check.error ?? 'Invalid image file.');
      return;
    }
    setFormError(null);
    setSelectedFile(file);
    if (filePreviewUrl) URL.revokeObjectURL(filePreviewUrl);
    setFilePreviewUrl(URL.createObjectURL(file));
    if (!title.trim()) {
      setTitle(file.name.replace(/\.[^/.]+$/, '').replace(/[-_]+/g, ' '));
    }
    setCategory('image');
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);

    const parsedTags = parseTagsInput(tagsRaw);

    if (mode === 'upload' && !isEditing) {
      if (!selectedFile) {
        setFormError('Please select an image file to upload.');
        return;
      }
      setSubmitting(true);
      try {
        await uploadImage({
          file: selectedFile,
          title: title.trim() || selectedFile.name,
          description,
          collectionId: collectionId || null,
          tags: parsedTags,
          notes,
          isFavorite,
        });
        showToast('Image saved to your local library.', 'success');
        onClose();
      } catch (err) {
        setFormError(err instanceof Error ? err.message : 'Failed to upload image.');
      } finally {
        setSubmitting(false);
      }
      return;
    }

    // Link / Image URL mode
    if (!isUploadedImageEdit) {
      const validated = validateAndNormalizeUrl(url);
      if (!validated.valid) {
        setFormError(validated.error ?? 'Please enter a valid URL.');
        return;
      }

      if (thumbnailUrl.trim() && !isSafeHttpUrl(thumbnailUrl.trim())) {
        setFormError('Preview image URL must be a valid HTTP or HTTPS link.');
        return;
      }
      if (faviconUrl.trim() && !isSafeHttpUrl(faviconUrl.trim())) {
        setFormError('Favicon URL must be a valid HTTP or HTTPS link.');
        return;
      }

      const dup = await findDuplicateBookmark(validated.sanitizedUrl, editingBookmark?.id);
      if (dup && !isEditing) {
        setDuplicate(dup);
        setFormError(
          `This URL is already saved as "${dup.existing.title}". Update the existing bookmark or enter a different URL.`
        );
        return;
      }
    }

    setSubmitting(true);
    try {
      const isImgKind =
        editingBookmark?.kind === 'image' ||
        category === 'image' ||
        isUploadedImageEdit;

      if (isEditing && editingBookmark) {
        await updateBookmark(editingBookmark.id, {
          url: isUploadedImageEdit ? editingBookmark.url : url,
          title: title.trim() || editingBookmark.title,
          description,
          thumbnailUrl: thumbnailUrl.trim(),
          faviconUrl: faviconUrl.trim(),
          category,
          kind: isImgKind ? 'image' : 'link',
          collectionId: collectionId || null,
          tags: parsedTags,
          notes,
          isFavorite,
        });
        showToast('Bookmark updated.', 'success');
      } else {
        await createBookmark({
          url,
          title: title.trim(),
          description,
          thumbnailUrl: thumbnailUrl.trim() || (category === 'image' ? url.trim() : ''),
          faviconUrl: faviconUrl.trim(),
          category,
          kind: isImgKind ? 'image' : 'link',
          collectionId: collectionId || null,
          tags: parsedTags,
          notes,
          isFavorite,
        });
        showToast('Bookmark saved to savealink.', 'success');
      }
      onClose();
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Unable to save bookmark.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-slate-950/50 backdrop-blur-xs overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-labelledby="save-bookmark-modal-title"
    >
      <div className="w-full max-w-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-2xl overflow-hidden my-auto">
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200 dark:border-slate-800">
          <div>
            <h2
              id="save-bookmark-modal-title"
              className="font-display text-lg font-semibold text-slate-900 dark:text-white"
            >
              {isEditing ? 'Edit saved item' : 'Save to savealink'}
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Stored privately in your browser’s IndexedDB database.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close save dialog"
            className="p-2 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {!isEditing && (
          <div className="px-6 pt-4">
            <div
              className="inline-flex p-1 rounded-lg bg-slate-100 dark:bg-slate-800"
              role="tablist"
              aria-label="Save item method"
            >
              <button
                type="button"
                role="tab"
                aria-selected={mode === 'link'}
                onClick={() => {
                  setMode('link');
                  setFormError(null);
                }}
                className={`inline-flex items-center gap-2 px-3.5 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                  mode === 'link'
                    ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                <Link2 className="w-3.5 h-3.5" />
                Save URL or Image Link
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={mode === 'upload'}
                onClick={() => {
                  setMode('upload');
                  setCategory('image');
                  setFormError(null);
                }}
                className={`inline-flex items-center gap-2 px-3.5 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                  mode === 'upload'
                    ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                <Upload className="w-3.5 h-3.5" />
                Upload Image File
              </button>
            </div>
          </div>
        )}

        <form onSubmit={handleSubmit} className="p-6 space-y-4 max-h-[78vh] overflow-y-auto">
          {formError && (
            <div
              role="alert"
              className="flex items-start gap-2.5 p-3 rounded-lg bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-900 text-xs text-red-700 dark:text-red-300"
            >
              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{formError}</span>
            </div>
          )}

          {mode === 'upload' && !isEditing ? (
            <div>
              <label
                htmlFor="image-file-input"
                className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5"
              >
                Image file (JPG, PNG, WebP, GIF — max 12 MB)
              </label>
              <label
                htmlFor="image-file-input"
                onDragOver={(e) => {
                  e.preventDefault();
                  e.stopPropagation();
                  setDragActive(true);
                }}
                onDragLeave={(e) => {
                  e.preventDefault();
                  e.stopPropagation();
                  setDragActive(false);
                }}
                onDrop={(e) => {
                  e.preventDefault();
                  e.stopPropagation();
                  setDragActive(false);
                  handleFileChange(e.dataTransfer.files?.[0] ?? null);
                }}
                className={`flex flex-col items-center justify-center border-2 border-dashed rounded-xl p-6 cursor-pointer transition-colors ${
                  dragActive
                    ? 'border-indigo-500 bg-indigo-50/80 dark:bg-indigo-950/50'
                    : 'border-slate-300 dark:border-slate-700 hover:border-indigo-400 dark:hover:border-indigo-500 bg-slate-50/70 dark:bg-slate-950/40'
                }`}
              >
                {filePreviewUrl ? (
                  <img
                    src={filePreviewUrl}
                    alt="Selected preview"
                    className="max-h-44 rounded-lg object-contain mb-2"
                  />
                ) : (
                  <ImageIcon className="w-8 h-8 text-indigo-500 mb-2" />
                )}
                <span className="text-sm font-medium text-slate-800 dark:text-slate-200 text-center">
                  {selectedFile
                    ? selectedFile.name
                    : 'Drop an image here, or choose from your device'}
                </span>
                <span className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                  Stored locally in IndexedDB Blob storage
                </span>
                <input
                  id="image-file-input"
                  type="file"
                  accept=".jpg,.jpeg,.png,.webp,.gif,image/jpeg,image/png,image/webp,image/gif"
                  className="sr-only"
                  onChange={(e) => handleFileChange(e.target.files?.[0] ?? null)}
                />
              </label>
            </div>
          ) : (
            !isUploadedImageEdit && (
              <div>
                <label
                  htmlFor="bookmark-url-input"
                  className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5"
                >
                  URL <span className="text-red-500">*</span>
                </label>
                <div className="flex gap-2">
                  <div className="relative flex-1">
                    <Globe className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      id="bookmark-url-input"
                      type="text"
                      required
                      value={url}
                      onChange={(e) => {
                        setUrl(e.target.value);
                        setDuplicate(null);
                      }}
                      onBlur={() => {
                        if (!isEditing && url.trim() && !title.trim()) {
                          void handleCheckAndFetchMetadata(url);
                        }
                      }}
                      placeholder={
                        category === 'image'
                          ? 'https://example.com/photo.jpg'
                          : 'https://example.com/article'
                      }
                      className="w-full pl-9 pr-3 py-2 text-sm rounded-lg bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                    />
                  </div>
                  <button
                    type="button"
                    onClick={() => void handleCheckAndFetchMetadata(url)}
                    disabled={fetchingMeta || !url.trim()}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700 disabled:opacity-50 transition-colors whitespace-nowrap shrink-0"
                  >
                    {fetchingMeta ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <RefreshCw className="w-3.5 h-3.5" />
                    )}
                    Fetch info
                  </button>
                </div>

                {duplicate && !isEditing && (
                  <div className="mt-2 flex items-start gap-2 p-2.5 rounded-lg bg-amber-50 dark:bg-amber-950/50 border border-amber-200 dark:border-amber-800 text-xs text-amber-800 dark:text-amber-200">
                    <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                    <span>
                      Duplicate detected: already saved as{' '}
                      <strong className="font-semibold">{duplicate.existing.title}</strong>.
                    </span>
                  </div>
                )}

                {metaNotice && (
                  <p
                    className={`mt-2 text-xs leading-relaxed ${
                      metaNotice.type === 'warning'
                        ? 'text-amber-700 dark:text-amber-300'
                        : 'text-indigo-600 dark:text-indigo-400'
                    }`}
                  >
                    {metaNotice.text}
                  </p>
                )}
              </div>
            )
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="sm:col-span-2">
              <label
                htmlFor="bookmark-title-input"
                className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5"
              >
                Title
              </label>
              <input
                id="bookmark-title-input"
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="Page or image title (auto-derived if left blank)"
                className="w-full px-3 py-2 text-sm rounded-lg bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-indigo-500"
              />
            </div>

            <div>
              <label
                htmlFor="bookmark-category-select"
                className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5"
              >
                Content category
              </label>
              <select
                id="bookmark-category-select"
                value={category}
                onChange={(e) => setCategory(e.target.value as ContentCategory)}
                className="w-full px-3 py-2 text-sm rounded-lg bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
              >
                {CATEGORIES.map((c) => (
                  <option key={c.value} value={c.value}>
                    {c.label}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label
                htmlFor="bookmark-collection-select"
                className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5"
              >
                Collection
              </label>
              <select
                id="bookmark-collection-select"
                value={collectionId}
                onChange={(e) => setCollectionId(e.target.value)}
                className="w-full px-3 py-2 text-sm rounded-lg bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
              >
                <option value="">Unorganized</option>
                {collections.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </div>

            <div className="sm:col-span-2">
              <label
                htmlFor="bookmark-desc-input"
                className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5"
              >
                Description
              </label>
              <textarea
                id="bookmark-desc-input"
                rows={2}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Brief summary of why this matters..."
                className="w-full px-3 py-2 text-sm rounded-lg bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-indigo-500"
              />
            </div>

            {mode === 'link' && !isUploadedImageEdit && (
              <>
                <div>
                  <label
                    htmlFor="bookmark-thumb-input"
                    className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5"
                  >
                    Preview image URL (optional)
                  </label>
                  <input
                    id="bookmark-thumb-input"
                    type="text"
                    value={thumbnailUrl}
                    onChange={(e) => setThumbnailUrl(e.target.value)}
                    placeholder="https://example.com/preview.jpg"
                    className="w-full px-3 py-2 text-sm rounded-lg bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  />
                </div>
                <div>
                  <label
                    htmlFor="bookmark-favicon-input"
                    className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5"
                  >
                    Favicon URL (optional)
                  </label>
                  <input
                    id="bookmark-favicon-input"
                    type="text"
                    value={faviconUrl}
                    onChange={(e) => setFaviconUrl(e.target.value)}
                    placeholder="https://example.com/favicon.ico"
                    className="w-full px-3 py-2 text-sm rounded-lg bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  />
                </div>
              </>
            )}

            <div className="sm:col-span-2">
              <label
                htmlFor="bookmark-tags-input"
                className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5"
              >
                Tags (comma-separated)
              </label>
              <input
                id="bookmark-tags-input"
                type="text"
                value={tagsRaw}
                onChange={(e) => setTagsRaw(e.target.value)}
                placeholder="design, reference, reading"
                className="w-full px-3 py-2 text-sm rounded-lg bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-indigo-500"
              />
            </div>

            <div className="sm:col-span-2">
              <label
                htmlFor="bookmark-notes-input"
                className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5"
              >
                Personal notes
              </label>
              <textarea
                id="bookmark-notes-input"
                rows={2}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Private reminders, quotes, or context..."
                className="w-full px-3 py-2 text-sm rounded-lg bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-indigo-500"
              />
            </div>
          </div>

          <div className="flex items-center justify-between pt-2 border-t border-slate-100 dark:border-slate-800">
            <label className="inline-flex items-center gap-2 cursor-pointer select-none text-sm text-slate-700 dark:text-slate-300">
              <input
                type="checkbox"
                checked={isFavorite}
                onChange={(e) => setIsFavorite(e.target.checked)}
                className="w-4 h-4 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
              />
              <Star
                className={`w-4 h-4 ${
                  isFavorite ? 'text-amber-500 fill-amber-500' : 'text-slate-400'
                }`}
              />
              Mark as favorite
            </label>

            <div className="flex items-center gap-2.5">
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2 text-sm font-medium rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={submitting}
                className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium rounded-lg bg-indigo-600 text-white hover:bg-indigo-700 dark:bg-indigo-500 dark:hover:bg-indigo-400 disabled:opacity-50 transition-colors"
              >
                {submitting && <Loader2 className="w-4 h-4 animate-spin" />}
                {isEditing ? 'Save changes' : 'Save bookmark'}
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}
