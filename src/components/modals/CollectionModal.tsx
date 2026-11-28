import React, { useEffect, useState } from 'react';
import { Loader2, Upload, X } from 'lucide-react';
import { useLibrary } from '../../hooks/useLibrary';
import { useToast } from '../../hooks/useToast';
import { uploadCollectionCoverImage } from '../../services/imageService';
import { Collection } from '../../types';
import { isSafeHttpUrl } from '../../utils/url';

interface CollectionModalProps {
  open: boolean;
  editingCollection?: Collection | null;
  onClose: () => void;
}

const COLOR_OPTIONS = [
  '#4F46E5',
  '#2563EB',
  '#7C3AED',
  '#0284C7',
  '#0D9488',
  '#9333EA',
  '#4338CA',
  '#DB2777',
];

const STARTER_COVERS = [
  { label: 'None', url: '' },
  { label: 'Studio Desk', url: '/src/assets/images/seed_design_studio_1795800335076.jpg' },
  { label: 'Tech Modular', url: '/src/assets/images/seed_tech_minimal_1795800335376.jpg' },
  { label: 'Coastal Travel', url: '/src/assets/images/seed_travel_coast_1795800335447.jpg' },
  { label: 'Reading Corner', url: '/src/assets/images/seed_reading_library_1795800336293.jpg' },
];

export function CollectionModal({
  open,
  editingCollection,
  onClose,
}: CollectionModalProps) {
  const { createCollection, updateCollection } = useLibrary();
  const { showToast } = useToast();

  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [coverImage, setCoverImage] = useState('');
  const [coverImagePath, setCoverImagePath] = useState('');
  const [color, setColor] = useState('#4F46E5');
  const [uploadingCover, setUploadingCover] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    if (editingCollection) {
      setName(editingCollection.name);
      setDescription(editingCollection.description);
      setCoverImage(editingCollection.coverImage);
      setCoverImagePath(editingCollection.coverImagePath ?? '');
      setColor(editingCollection.color || '#4F46E5');
    } else {
      setName('');
      setDescription('');
      setCoverImage('');
      setCoverImagePath('');
      setColor('#4F46E5');
    }
    setUploadingCover(false);
    setError(null);
  }, [open, editingCollection]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!name.trim()) {
      setError('Collection name is required.');
      return;
    }

    if (coverImage.trim() && !isSafeHttpUrl(coverImage.trim())) {
      setError('Cover image must be a valid HTTP/HTTPS URL or built-in cover.');
      return;
    }

    try {
      if (editingCollection) {
        await updateCollection(editingCollection.id, {
          name: name.trim(),
          description,
          coverImage: coverImage.trim(),
          coverImagePath,
          color,
        });
        showToast(`Collection "${name.trim()}" updated.`, 'success');
      } else {
        await createCollection({
          name: name.trim(),
          description,
          coverImage: coverImage.trim(),
          coverImagePath,
          color,
        });
        showToast(`Collection "${name.trim()}" created.`, 'success');
      }
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save collection.');
    }
  };

  const handleCoverUpload = async (file: File | null) => {
    if (!file) return;
    setError(null);
    setUploadingCover(true);
    try {
      const asset = await uploadCollectionCoverImage(file, editingCollection?.id ?? null);
      if (asset.publicUrl) {
        setCoverImage(asset.publicUrl);
      }
      setCoverImagePath(asset.storagePath);
      showToast('Cover image uploaded.', 'success');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Cover upload failed.');
    } finally {
      setUploadingCover(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/50 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="collection-modal-title"
    >
      <div className="w-full max-w-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-2xl overflow-hidden">
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200 dark:border-slate-800">
          <h2
            id="collection-modal-title"
            className="font-display text-lg font-semibold text-slate-900 dark:text-white"
          >
            {editingCollection ? 'Edit collection' : 'New collection'}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close collection modal"
            className="p-2 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-4">
          {error && (
            <p className="text-xs text-red-600 dark:text-red-400 bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-900 rounded-lg p-2.5">
              {error}
            </p>
          )}

          <div>
            <label
              htmlFor="collection-name-input"
              className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5"
            >
              Collection name <span className="text-red-500">*</span>
            </label>
            <input
              id="collection-name-input"
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. Product Inspiration"
              className="w-full px-3 py-2 text-sm rounded-lg bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
            />
          </div>

          <div>
            <label
              htmlFor="collection-desc-input"
              className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5"
            >
              Description
            </label>
            <textarea
              id="collection-desc-input"
              rows={2}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="What belongs in this collection?"
              className="w-full px-3 py-2 text-sm rounded-lg bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
            />
          </div>

          <div>
            <span className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-2">
              Theme color
            </span>
            <div className="flex flex-wrap gap-2">
              {COLOR_OPTIONS.map((hex) => (
                <button
                  key={hex}
                  type="button"
                  onClick={() => setColor(hex)}
                  aria-label={`Select color ${hex}`}
                  aria-pressed={color === hex}
                  className={`w-7 h-7 rounded-lg transition-transform ${
                    color === hex ? 'ring-2 ring-offset-2 ring-indigo-500 scale-105' : ''
                  }`}
                  style={{ backgroundColor: hex }}
                />
              ))}
            </div>
          </div>

          <div>
            <label
              htmlFor="collection-cover-input"
              className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5"
            >
              Cover image URL (optional)
            </label>
            <div className="flex gap-2">
              <input
                id="collection-cover-input"
                type="text"
                value={coverImage}
                onChange={(e) => {
                  setCoverImage(e.target.value);
                  setCoverImagePath('');
                }}
                placeholder="https://example.com/cover.jpg"
                className="flex-1 px-3 py-2 text-sm rounded-lg bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
              />
              <label className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer shrink-0">
                {uploadingCover ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Upload className="w-3.5 h-3.5" />
                )}
                <span>{uploadingCover ? 'Uploading...' : 'Upload'}</span>
                <input
                  type="file"
                  accept="image/jpeg,image/png,image/webp,image/gif"
                  className="sr-only"
                  disabled={uploadingCover}
                  onChange={(e) => {
                    void handleCoverUpload(e.target.files?.[0] ?? null);
                    e.target.value = '';
                  }}
                />
              </label>
            </div>
            <div className="mt-2 flex flex-wrap gap-1.5">
              {STARTER_COVERS.map((preset) => (
                <button
                  key={preset.label}
                  type="button"
                  onClick={() => setCoverImage(preset.url)}
                  className={`px-2.5 py-1 text-[11px] font-medium rounded-md border transition-colors ${
                    coverImage === preset.url
                      ? 'border-indigo-500 bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300'
                      : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-400 hover:bg-slate-50 dark:hover:bg-slate-800'
                  }`}
                >
                  {preset.label}
                </button>
              ))}
            </div>
          </div>

          <div className="flex items-center justify-end gap-2.5 pt-3 border-t border-slate-100 dark:border-slate-800">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-sm font-medium rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-4 py-2 text-sm font-medium rounded-lg bg-indigo-600 text-white hover:bg-indigo-700 dark:bg-indigo-500 dark:hover:bg-indigo-400"
            >
              {editingCollection ? 'Save collection' : 'Create collection'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
