import React, { useEffect } from 'react';
import {
  Calendar,
  Copy,
  Download,
  Edit3,
  ExternalLink,
  Folder,
  Globe,
  Star,
  Trash2,
  X,
} from 'lucide-react';
import { Bookmark, Collection } from '../../types';
import { isSafeHttpUrl } from '../../utils/url';
import { BookmarkImage } from '../common/BookmarkImage';

interface BookmarkDetailModalProps {
  bookmark: Bookmark | null;
  collection?: Collection;
  onClose: () => void;
  onEdit: (bookmark: Bookmark) => void;
  onToggleFavorite: (bookmark: Bookmark) => void;
  onCopyLink: (bookmark: Bookmark) => void;
  onDownloadImage?: (bookmark: Bookmark) => void;
  onDelete: (bookmark: Bookmark) => void;
}

export function BookmarkDetailModal({
  bookmark,
  collection,
  onClose,
  onEdit,
  onToggleFavorite,
  onCopyLink,
  onDownloadImage,
  onDelete,
}: BookmarkDetailModalProps) {
  useEffect(() => {
    if (!bookmark) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [bookmark, onClose]);

  if (!bookmark) return null;

  const isUploadedImage = bookmark.url.startsWith('savealink-image://');
  const canOpenExternal = isSafeHttpUrl(bookmark.url) && !isUploadedImage;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-6 bg-slate-950/60 backdrop-blur-xs overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-labelledby="detail-modal-title"
      onClick={onClose}
    >
      <div
        className="w-full max-w-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-2xl overflow-hidden my-auto"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="relative bg-slate-100 dark:bg-slate-950 max-h-[52vh] flex items-center justify-center overflow-hidden border-b border-slate-200 dark:border-slate-800">
          <div className="w-full h-72 sm:h-96">
            <BookmarkImage
              bookmark={bookmark}
              preferThumbnail={false}
              className="w-full h-full object-contain bg-slate-100 dark:bg-slate-950"
            />
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close item details"
            className="absolute top-3 right-3 p-2 rounded-lg bg-white/90 dark:bg-slate-900/90 text-slate-700 dark:text-slate-200 border border-slate-200/80 dark:border-slate-700 hover:bg-white dark:hover:bg-slate-800 transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-6 space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
            <div className="space-y-1.5 min-w-0">
              <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                <Globe className="w-3.5 h-3.5 shrink-0" />
                <span className="font-mono truncate">{bookmark.domain || bookmark.kind}</span>
                <span aria-hidden="true">·</span>
                <span className="capitalize">{bookmark.category}</span>
                {collection && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span className="inline-flex items-center gap-1 text-slate-700 dark:text-slate-200 font-medium">
                      <Folder className="w-3.5 h-3.5 text-indigo-500" />
                      {collection.name}
                    </span>
                  </>
                )}
              </div>

              <h2
                id="detail-modal-title"
                className="font-display text-xl font-bold text-slate-900 dark:text-white leading-snug"
              >
                {bookmark.title}
              </h2>
            </div>

            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => onToggleFavorite(bookmark)}
                aria-label={bookmark.isFavorite ? 'Remove favorite' : 'Add favorite'}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border transition-colors ${
                  bookmark.isFavorite
                    ? 'bg-amber-50 dark:bg-amber-950/50 border-amber-300 dark:border-amber-700 text-amber-800 dark:text-amber-200'
                    : 'border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800'
                }`}
              >
                <Star className={`w-3.5 h-3.5 ${bookmark.isFavorite ? 'fill-amber-500 text-amber-500' : ''}`} />
                {bookmark.isFavorite ? 'Favorited' : 'Favorite'}
              </button>
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onEdit(bookmark);
                }}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors"
              >
                <Edit3 className="w-3.5 h-3.5" />
                Edit
              </button>
              {canOpenExternal && (
                <a
                  href={bookmark.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg bg-indigo-600 text-white hover:bg-indigo-700 dark:bg-indigo-500 dark:hover:bg-indigo-400 transition-colors"
                >
                  <ExternalLink className="w-3.5 h-3.5" />
                  Open link
                </a>
              )}
            </div>
          </div>

          {bookmark.description && (
            <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
              {bookmark.description}
            </p>
          )}

          {bookmark.notes && (
            <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-950/70 border border-slate-200 dark:border-slate-800">
              <div className="text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                Personal notes
              </div>
              <p className="text-sm text-slate-600 dark:text-slate-300 whitespace-pre-wrap leading-relaxed">
                {bookmark.notes}
              </p>
            </div>
          )}

          {bookmark.tags.length > 0 && (
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-500 dark:text-slate-400">
              <span className="font-medium text-slate-700 dark:text-slate-300">Tags:</span>
              {bookmark.tags.map((t) => (
                <span key={t} className="font-mono text-indigo-600 dark:text-indigo-400">
                  #{t}
                </span>
              ))}
            </div>
          )}

          <div className="pt-4 border-t border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3 text-xs text-slate-500 dark:text-slate-400">
            <div className="flex flex-wrap items-center gap-4 tabular-nums">
              <span className="inline-flex items-center gap-1.5">
                <Calendar className="w-3.5 h-3.5" />
                Saved {new Date(bookmark.createdAt).toLocaleString()}
              </span>
              {bookmark.sourceInfo && <span>{bookmark.sourceInfo}</span>}
            </div>

            <div className="flex items-center gap-2">
              {isUploadedImage ? (
                bookmark.imageId &&
                onDownloadImage && (
                  <button
                    type="button"
                    onClick={() => onDownloadImage(bookmark)}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
                  >
                    <Download className="w-3.5 h-3.5" />
                    Download image
                  </button>
                )
              ) : (
                <button
                  type="button"
                  onClick={() => onCopyLink(bookmark)}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
                >
                  <Copy className="w-3.5 h-3.5" />
                  Copy URL
                </button>
              )}
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onDelete(bookmark);
                }}
                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/50 transition-colors"
              >
                <Trash2 className="w-3.5 h-3.5" />
                Move to Trash
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
