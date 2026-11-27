import React, { useEffect, useRef, useState } from 'react';
import {
  Copy,
  Download,
  Edit3,
  ExternalLink,
  FolderInput,
  Globe,
  MoreHorizontal,
  RotateCcw,
  Star,
  Trash2,
} from 'lucide-react';
import { Bookmark, CardDensity, Collection, ViewMode } from '../../types';
import { formatRelativeDate } from '../../utils/format';
import { isSafeHttpUrl } from '../../utils/url';
import { BookmarkImage } from '../common/BookmarkImage';
import { HighlightText } from '../common/HighlightText';

interface BookmarkCardProps {
  bookmark: Bookmark;
  collection?: Collection;
  collections: Collection[];
  viewMode: ViewMode;
  density?: CardDensity;
  searchQuery?: string;
  isTrashView?: boolean;
  onOpenDetail: (bookmark: Bookmark) => void;
  onEdit: (bookmark: Bookmark) => void;
  onToggleFavorite: (bookmark: Bookmark) => void;
  onMoveToCollection: (bookmark: Bookmark, collectionId: string | null) => void;
  onCopyLink: (bookmark: Bookmark) => void;
  onDownloadImage?: (bookmark: Bookmark) => void;
  onDelete: (bookmark: Bookmark) => void;
  onRestore?: (bookmark: Bookmark) => void;
  onPermanentDelete?: (bookmark: Bookmark) => void;
}

export function BookmarkCard({
  bookmark,
  collection,
  collections,
  viewMode,
  density = 'comfortable',
  searchQuery = '',
  isTrashView = false,
  onOpenDetail,
  onEdit,
  onToggleFavorite,
  onMoveToCollection,
  onCopyLink,
  onDownloadImage,
  onDelete,
  onRestore,
  onPermanentDelete,
}: BookmarkCardProps) {
  const [menuOpen, setMenuOpen] = useState(false);
  const [moveMenuOpen, setMoveMenuOpen] = useState(false);
  const [faviconError, setFaviconError] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!menuOpen) return;
    const onOutsideClick = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setMenuOpen(false);
        setMoveMenuOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setMenuOpen(false);
        setMoveMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', onOutsideClick);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onOutsideClick);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [menuOpen]);

  const isUploadedImage = bookmark.url.startsWith('savealink-image://');
  const canOpenExternal = isSafeHttpUrl(bookmark.url) && !isUploadedImage;
  const paddingCls = density === 'compact' ? 'p-3.5' : 'p-4';

  const renderMenu = () => (
    <div className="relative" ref={menuRef}>
      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          setMenuOpen((prev) => !prev);
          setMoveMenuOpen(false);
        }}
        aria-label={`More actions for ${bookmark.title}`}
        aria-expanded={menuOpen}
        className="p-1.5 rounded-lg text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
      >
        <MoreHorizontal className="w-4 h-4" />
      </button>

      {menuOpen && (
        <div
          className="absolute right-0 mt-1.5 w-52 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 shadow-xl py-1.5 z-30 text-sm"
          role="menu"
          onClick={(e) => e.stopPropagation()}
        >
          {isTrashView ? (
            <>
              {onRestore && (
                <button
                  type="button"
                  onClick={() => {
                    setMenuOpen(false);
                    onRestore(bookmark);
                  }}
                  className="w-full flex items-center gap-2.5 px-3.5 py-2 text-left text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors"
                  role="menuitem"
                >
                  <RotateCcw className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
                  Restore bookmark
                </button>
              )}
              {onPermanentDelete && (
                <button
                  type="button"
                  onClick={() => {
                    setMenuOpen(false);
                    onPermanentDelete(bookmark);
                  }}
                  className="w-full flex items-center gap-2.5 px-3.5 py-2 text-left text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/50 transition-colors"
                  role="menuitem"
                >
                  <Trash2 className="w-4 h-4" />
                  Delete permanently
                </button>
              )}
            </>
          ) : (
            <>
              {canOpenExternal && (
                <a
                  href={bookmark.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={() => setMenuOpen(false)}
                  className="w-full flex items-center gap-2.5 px-3.5 py-2 text-left text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors"
                  role="menuitem"
                >
                  <ExternalLink className="w-4 h-4 text-slate-400" />
                  Open link
                </a>
              )}
              <button
                type="button"
                onClick={() => {
                  setMenuOpen(false);
                  onEdit(bookmark);
                }}
                className="w-full flex items-center gap-2.5 px-3.5 py-2 text-left text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors"
                role="menuitem"
              >
                <Edit3 className="w-4 h-4 text-slate-400" />
                Edit details
              </button>
              {isUploadedImage ? (
                bookmark.imageId &&
                onDownloadImage && (
                  <button
                    type="button"
                    onClick={() => {
                      setMenuOpen(false);
                      onDownloadImage(bookmark);
                    }}
                    className="w-full flex items-center gap-2.5 px-3.5 py-2 text-left text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors"
                    role="menuitem"
                  >
                    <Download className="w-4 h-4 text-slate-400" />
                    Download image
                  </button>
                )
              ) : (
                <button
                  type="button"
                  onClick={() => {
                    setMenuOpen(false);
                    onCopyLink(bookmark);
                  }}
                  className="w-full flex items-center gap-2.5 px-3.5 py-2 text-left text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors"
                  role="menuitem"
                >
                  <Copy className="w-4 h-4 text-slate-400" />
                  Copy link
                </button>
              )}
              <button
                type="button"
                onClick={() => {
                  setMenuOpen(false);
                  onToggleFavorite(bookmark);
                }}
                className="w-full flex items-center gap-2.5 px-3.5 py-2 text-left text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors"
                role="menuitem"
              >
                <Star
                  className={`w-4 h-4 ${
                    bookmark.isFavorite
                      ? 'text-amber-500 fill-amber-500'
                      : 'text-slate-400'
                  }`}
                />
                {bookmark.isFavorite ? 'Remove favorite' : 'Add to favorites'}
              </button>

              <div className="border-t border-slate-100 dark:border-slate-800 my-1" />

              <button
                type="button"
                onClick={() => setMoveMenuOpen((v) => !v)}
                className="w-full flex items-center justify-between px-3.5 py-2 text-left text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors"
                role="menuitem"
              >
                <span className="flex items-center gap-2.5">
                  <FolderInput className="w-4 h-4 text-slate-400" />
                  Move to collection
                </span>
                <span className="text-xs text-slate-400">{moveMenuOpen ? '−' : '+'}</span>
              </button>

              {moveMenuOpen && (
                <div className="max-h-40 overflow-y-auto bg-slate-50 dark:bg-slate-950/60 py-1 border-y border-slate-100 dark:border-slate-800">
                  <button
                    type="button"
                    onClick={() => {
                      setMenuOpen(false);
                      setMoveMenuOpen(false);
                      onMoveToCollection(bookmark, null);
                    }}
                    className={`w-full text-left px-6 py-1.5 text-xs hover:bg-slate-100 dark:hover:bg-slate-800 ${
                      bookmark.collectionId === null
                        ? 'font-semibold text-indigo-600 dark:text-indigo-400'
                        : 'text-slate-600 dark:text-slate-300'
                    }`}
                  >
                    Unorganized
                  </button>
                  {collections.map((col) => (
                    <button
                      key={col.id}
                      type="button"
                      onClick={() => {
                        setMenuOpen(false);
                        setMoveMenuOpen(false);
                        onMoveToCollection(bookmark, col.id);
                      }}
                      className={`w-full text-left px-6 py-1.5 text-xs truncate hover:bg-slate-100 dark:hover:bg-slate-800 ${
                        bookmark.collectionId === col.id
                          ? 'font-semibold text-indigo-600 dark:text-indigo-400'
                          : 'text-slate-600 dark:text-slate-300'
                      }`}
                    >
                      {col.name}
                    </button>
                  ))}
                </div>
              )}

              <div className="border-t border-slate-100 dark:border-slate-800 my-1" />

              <button
                type="button"
                onClick={() => {
                  setMenuOpen(false);
                  onDelete(bookmark);
                }}
                className="w-full flex items-center gap-2.5 px-3.5 py-2 text-left text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/50 transition-colors"
                role="menuitem"
              >
                <Trash2 className="w-4 h-4" />
                Move to Trash
              </button>
            </>
          )}
        </div>
      )}
    </div>
  );

  if (viewMode === 'list') {
    return (
      <article className="group flex items-center gap-4 px-4 py-3.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700 hover:shadow-[0_4px_16px_-6px_rgba(15,23,42,0.07)] transition-all duration-150">
        <button
          type="button"
          onClick={() => onOpenDetail(bookmark)}
          aria-label={`Inspect ${bookmark.title}`}
          className="w-16 h-12 rounded-lg overflow-hidden shrink-0 border border-slate-200/70 dark:border-slate-800 bg-slate-50 dark:bg-slate-800 focus-visible:outline-2 focus-visible:outline-indigo-600"
        >
          <BookmarkImage
            bookmark={bookmark}
            className="w-full h-full object-cover group-hover:scale-[1.03] transition-transform duration-200"
          />
        </button>

        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => onOpenDetail(bookmark)}
              className="text-left font-display text-[14.5px] font-semibold tracking-tight text-slate-900 dark:text-white hover:text-indigo-600 dark:hover:text-indigo-400 truncate transition-colors"
            >
              <HighlightText text={bookmark.title} query={searchQuery} />
            </button>
          </div>

          {bookmark.description && (
            <p className="text-xs text-slate-500 dark:text-slate-400 truncate mt-0.5 leading-relaxed">
              <HighlightText text={bookmark.description} query={searchQuery} />
            </p>
          )}

          <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-slate-500 dark:text-slate-400 mt-1.5">
            <span className="font-mono text-[11px] truncate max-w-[180px] text-slate-500 dark:text-slate-400">
              <HighlightText text={bookmark.domain || bookmark.kind} query={searchQuery} />
            </span>
            {collection && (
              <>
                <span aria-hidden="true" className="text-slate-300 dark:text-slate-700">·</span>
                <span className="truncate max-w-[120px] text-slate-600 dark:text-slate-300 font-medium">
                  {collection.name}
                </span>
              </>
            )}
            <span aria-hidden="true" className="text-slate-300 dark:text-slate-700">·</span>
            <span className="tabular-nums text-[11px]">{formatRelativeDate(bookmark.createdAt)}</span>
            {bookmark.tags.length > 0 && (
              <>
                <span aria-hidden="true" className="text-slate-300 dark:text-slate-700">·</span>
                <span className="truncate max-w-[200px] text-slate-400 dark:text-slate-500">
                  {bookmark.tags.slice(0, 3).map((t) => `#${t}`).join(' ')}
                </span>
              </>
            )}
          </div>
        </div>

        <div className="flex items-center gap-1 shrink-0">
          {!isTrashView && (
            <button
              type="button"
              onClick={() => onToggleFavorite(bookmark)}
              aria-label={
                bookmark.isFavorite
                  ? `Remove ${bookmark.title} from favorites`
                  : `Add ${bookmark.title} to favorites`
              }
              className="p-2 rounded-lg text-slate-400 hover:text-amber-500 hover:bg-slate-100/80 dark:hover:bg-slate-800 transition-colors"
            >
              <Star
                className={`w-4 h-4 ${
                  bookmark.isFavorite ? 'text-amber-500 fill-amber-500' : ''
                }`}
              />
            </button>
          )}
          {canOpenExternal && !isTrashView && (
            <a
              href={bookmark.url}
              target="_blank"
              rel="noopener noreferrer"
              aria-label={`Open ${bookmark.title} in new tab`}
              className="p-2 rounded-lg text-slate-400 hover:text-indigo-600 dark:hover:text-indigo-400 hover:bg-slate-100/80 dark:hover:bg-slate-800 transition-colors"
            >
              <ExternalLink className="w-4 h-4" />
            </a>
          )}
          {renderMenu()}
        </div>
      </article>
    );
  }

  return (
    <article className="group flex flex-col rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700 shadow-[0_1px_2px_rgba(15,23,42,0.03)] hover:shadow-[0_10px_28px_-10px_rgba(15,23,42,0.1)] dark:hover:shadow-[0_10px_28px_-10px_rgba(0,0,0,0.45)] transition-all duration-200 overflow-visible">
      <div className="relative aspect-16/10 w-full overflow-hidden rounded-t-2xl bg-slate-50 dark:bg-slate-800 border-b border-slate-100 dark:border-slate-800">
        <button
          type="button"
          onClick={() => onOpenDetail(bookmark)}
          aria-label={`View details for ${bookmark.title}`}
          className="w-full h-full block focus-visible:outline-2 focus-visible:outline-indigo-600"
        >
          <BookmarkImage
            bookmark={bookmark}
            className="w-full h-full object-cover group-hover:scale-[1.03] transition-transform duration-300"
          />
        </button>

        {!isTrashView && (
          <div className="absolute top-2.5 right-2.5 flex items-center gap-1.5">
            {canOpenExternal && (
              <a
                href={bookmark.url}
                target="_blank"
                rel="noopener noreferrer"
                onClick={(e) => e.stopPropagation()}
                aria-label={`Open ${bookmark.title} in new tab`}
                className="w-8 h-8 rounded-lg flex items-center justify-center bg-white/90 dark:bg-slate-900/85 text-slate-600 dark:text-slate-300 hover:text-indigo-600 dark:hover:text-indigo-400 shadow-xs backdrop-blur-xs opacity-0 group-hover:opacity-100 focus-visible:opacity-100 transition-all duration-150"
              >
                <ExternalLink className="w-3.5 h-3.5" />
              </a>
            )}
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onToggleFavorite(bookmark);
              }}
              aria-label={
                bookmark.isFavorite
                  ? `Remove ${bookmark.title} from favorites`
                  : `Add ${bookmark.title} to favorites`
              }
              className={`w-8 h-8 rounded-lg flex items-center justify-center transition-all duration-150 shadow-xs backdrop-blur-xs ${
                bookmark.isFavorite
                  ? 'bg-white/95 dark:bg-slate-900/95 text-amber-500 opacity-100'
                  : 'bg-white/85 dark:bg-slate-900/80 text-slate-500 hover:text-amber-500 opacity-0 group-hover:opacity-100 focus-visible:opacity-100'
              }`}
            >
              <Star className={`w-4 h-4 ${bookmark.isFavorite ? 'fill-amber-500' : ''}`} />
            </button>
          </div>
        )}
      </div>

      <div className={`flex-1 flex flex-col ${paddingCls}`}>
        <div className="flex items-start justify-between gap-2">
          <button
            type="button"
            onClick={() => onOpenDetail(bookmark)}
            className="text-left font-display text-[15px] font-semibold tracking-tight leading-snug text-slate-900 dark:text-white hover:text-indigo-600 dark:hover:text-indigo-400 line-clamp-2 transition-colors"
          >
            <HighlightText text={bookmark.title} query={searchQuery} />
          </button>
          <div className="-mt-1 -mr-1.5 shrink-0">{renderMenu()}</div>
        </div>

        {bookmark.description && (
          <p className="mt-1.5 text-xs leading-relaxed text-slate-500 dark:text-slate-400 line-clamp-2">
            <HighlightText text={bookmark.description} query={searchQuery} />
          </p>
        )}

        <div className="mt-auto pt-3.5 flex items-center justify-between gap-2 text-xs text-slate-500 dark:text-slate-400">
          <div className="flex items-center gap-1.5 min-w-0">
            {bookmark.faviconUrl && !faviconError ? (
              <img
                src={bookmark.faviconUrl}
                alt=""
                className="w-3.5 h-3.5 rounded-xs shrink-0"
                referrerPolicy="no-referrer"
                onError={() => setFaviconError(true)}
              />
            ) : (
              <Globe className="w-3.5 h-3.5 text-slate-400 shrink-0" aria-hidden="true" />
            )}
            <span className="font-mono text-[11px] truncate text-slate-500 dark:text-slate-400">
              <HighlightText text={bookmark.domain || bookmark.kind} query={searchQuery} />
            </span>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            {collection && (
              <>
                <span className="truncate max-w-[100px] text-slate-600 dark:text-slate-300 font-medium">
                  {collection.name}
                </span>
                <span aria-hidden="true" className="text-slate-300 dark:text-slate-700">·</span>
              </>
            )}
            <span className="tabular-nums text-[11px] text-slate-400 dark:text-slate-500">
              {formatRelativeDate(bookmark.createdAt)}
            </span>
          </div>
        </div>

        {bookmark.tags.length > 0 && (
          <div className="mt-2.5 pt-2.5 border-t border-slate-100 dark:border-slate-800/80 text-[11px] text-slate-400 dark:text-slate-500 truncate">
            {bookmark.tags.slice(0, 4).map((tag, i) => (
              <React.Fragment key={tag}>
                {i > 0 && <span className="mx-1.5 text-slate-300 dark:text-slate-700">·</span>}
                <span>
                  #<HighlightText text={tag} query={searchQuery} />
                </span>
              </React.Fragment>
            ))}
          </div>
        )}
      </div>
    </article>
  );
}
