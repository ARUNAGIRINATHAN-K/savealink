import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Download,
  Edit3,
  ExternalLink,
  FolderInput,
  Image as ImageIcon,
  Link2,
  Maximize2,
  Star,
  Trash2,
  Upload,
} from 'lucide-react';
import { FilterBar } from '../components/bookmarks/FilterBar';
import { BookmarkImage } from '../components/common/BookmarkImage';
import { EmptyState } from '../components/common/EmptyState';
import { HighlightText } from '../components/common/HighlightText';
import { SkeletonGrid } from '../components/common/SkeletonGrid';
import { useAppActions } from '../components/layout/AppShell';
import { useLibrary } from '../hooks/useLibrary';
import { ContentCategory, SortOption } from '../types';
import { formatRelativeDate } from '../utils/format';
import { filterAndSortBookmarks } from '../utils/search';
import { isSafeHttpUrl } from '../utils/url';

export function Images() {
  const { activeBookmarks, collections, tags, settings, loading } = useLibrary();
  const {
    searchQuery,
    setSearchQuery,
    openSaveModal,
    openEditModal,
    openDetailModal,
    handleToggleFavorite,
    handleMoveToCollection,
    handleDownloadImage,
    requestDeleteBookmark,
  } = useAppActions();

  const [collectionId, setCollectionId] = useState('all');
  const [category, setCategory] = useState<ContentCategory | 'all'>('all');
  const [tag, setTag] = useState('all');
  const [favoritesOnly, setFavoritesOnly] = useState(false);
  const [sortBy, setSortBy] = useState<SortOption>(settings.defaultSort);
  const [moveMenuItemId, setMoveMenuItemId] = useState<string | null>(null);
  const moveMenuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    setSortBy(settings.defaultSort);
  }, [settings.defaultSort]);

  useEffect(() => {
    if (!moveMenuItemId) return;
    const onOutside = (e: MouseEvent) => {
      if (moveMenuRef.current && !moveMenuRef.current.contains(e.target as Node)) {
        setMoveMenuItemId(null);
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMoveMenuItemId(null);
    };
    document.addEventListener('mousedown', onOutside);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onOutside);
      document.removeEventListener('keydown', onKey);
    };
  }, [moveMenuItemId]);

  const activeImageTags = useMemo(() => {
    const used = new Set<string>();
    for (const bm of activeBookmarks) {
      if (bm.kind === 'image') {
        for (const t of bm.tags) used.add(t);
      }
    }
    return tags.filter((t) => used.has(t.name));
  }, [activeBookmarks, tags]);

  const images = useMemo(() => {
    return filterAndSortBookmarks(activeBookmarks, collections, {
      query: searchQuery,
      kind: 'image',
      collectionId,
      category,
      tag,
      favoritesOnly,
      sortBy,
    });
  }, [activeBookmarks, collections, searchQuery, collectionId, category, tag, favoritesOnly, sortBy]);

  const collectionMap = useMemo(
    () => new Map(collections.map((c) => [c.id, c])),
    [collections]
  );

  const hasActiveFilters =
    Boolean(searchQuery.trim()) ||
    collectionId !== 'all' ||
    category !== 'all' ||
    tag !== 'all' ||
    favoritesOnly;

  const clearFilters = () => {
    setSearchQuery('');
    setCollectionId('all');
    setCategory('all');
    setTag('all');
    setFavoritesOnly(false);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-[26px] sm:text-[28px] font-bold text-slate-900 dark:text-white tracking-[-0.025em] leading-tight text-balance">
            Images
          </h1>
          <p className="mt-1.5 text-sm text-slate-500 dark:text-slate-400 leading-relaxed">
            Visual inspiration saved from image URLs or uploaded directly into browser storage (up to 12 MB per file).
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={() => openSaveModal({ mode: 'link', defaultCategory: 'image' })}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs sm:text-sm font-medium rounded-xl border border-slate-200/90 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 hover:border-slate-300 dark:hover:border-slate-700 hover:bg-slate-50/70 dark:hover:bg-slate-800/80 shadow-[0_1px_2px_rgba(15,23,42,0.03)] transition-all duration-150 whitespace-nowrap"
          >
            <Link2 className="w-4 h-4" />
            Save image URL
          </button>
          <button
            type="button"
            onClick={() => openSaveModal({ mode: 'upload' })}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs sm:text-sm font-medium rounded-xl bg-indigo-600 hover:bg-indigo-700 active:scale-[0.98] dark:bg-indigo-500 dark:hover:bg-indigo-400 text-white shadow-[0_1px_2px_rgba(79,70,229,0.25)] transition-all duration-150 whitespace-nowrap"
          >
            <Upload className="w-4 h-4" />
            Upload image
          </button>
        </div>
      </div>

      <FilterBar
        hideKindFilter
        collectionId={collectionId}
        onCollectionChange={setCollectionId}
        category={category}
        onCategoryChange={setCategory}
        tag={tag}
        onTagChange={setTag}
        favoritesOnly={favoritesOnly}
        onFavoritesOnlyChange={setFavoritesOnly}
        sortBy={sortBy}
        onSortChange={setSortBy}
        collections={collections}
        tags={activeImageTags}
        hasActiveFilters={hasActiveFilters}
        onClearFilters={clearFilters}
        resultCount={images.length}
      />

      {loading ? (
        <SkeletonGrid count={6} />
      ) : images.length === 0 ? (
        <EmptyState
          icon={ImageIcon}
          title="No images in your visual library"
          description="Upload JPG, PNG, WebP, or GIF files from your device or save any image URL for visual reference."
          actionLabel="Upload image"
          onAction={() => openSaveModal({ mode: 'upload' })}
          secondaryLabel={hasActiveFilters ? 'Clear filters' : undefined}
          onSecondaryAction={hasActiveFilters ? clearFilters : undefined}
        />
      ) : (
        <div
          className="columns-1 sm:columns-2 lg:columns-3 xl:columns-4 gap-5 space-y-5"
          data-testid="images-masonry"
        >
          {images.map((item) => {
            const col = item.collectionId ? collectionMap.get(item.collectionId) : undefined;
            const canOpen =
              isSafeHttpUrl(item.url) && !item.url.startsWith('savealink-image://');
            return (
              <article
                key={item.id}
                className="break-inside-avoid group rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700 shadow-[0_1px_2px_rgba(15,23,42,0.03)] hover:shadow-[0_10px_28px_-10px_rgba(15,23,42,0.1)] dark:hover:shadow-[0_10px_28px_-10px_rgba(0,0,0,0.45)] overflow-hidden transition-all duration-200"
              >
                <div className="relative bg-slate-50 dark:bg-slate-800 overflow-hidden">
                  <button
                    type="button"
                    onClick={() => openDetailModal(item)}
                    aria-label={`Preview ${item.title}`}
                    className="w-full block focus-visible:outline-2 focus-visible:outline-indigo-600"
                  >
                    <BookmarkImage
                      bookmark={item}
                      className="w-full h-auto object-cover group-hover:scale-[1.03] transition-transform duration-300"
                    />
                  </button>

                  <div className="absolute top-2.5 right-2.5 flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => handleToggleFavorite(item)}
                      aria-label={
                        item.isFavorite
                          ? `Remove ${item.title} from favorites`
                          : `Add ${item.title} to favorites`
                      }
                      className={`w-8 h-8 rounded-lg flex items-center justify-center shadow-xs backdrop-blur-xs transition-all duration-150 ${
                        item.isFavorite
                          ? 'bg-white/95 dark:bg-slate-900/95 text-amber-500 opacity-100'
                          : 'bg-white/85 dark:bg-slate-900/80 text-slate-600 hover:text-amber-500 opacity-0 group-hover:opacity-100 focus-visible:opacity-100'
                      }`}
                    >
                      <Star className={`w-4 h-4 ${item.isFavorite ? 'fill-amber-500' : ''}`} />
                    </button>
                    <button
                      type="button"
                      onClick={() => openDetailModal(item)}
                      aria-label={`Open full preview of ${item.title}`}
                      className="w-8 h-8 rounded-lg bg-white/90 dark:bg-slate-900/85 text-slate-700 dark:text-slate-200 hover:bg-white dark:hover:bg-slate-900 flex items-center justify-center shadow-xs backdrop-blur-xs opacity-0 group-hover:opacity-100 focus-visible:opacity-100 transition-all duration-150"
                    >
                      <Maximize2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>

                <div className="p-4 space-y-2">
                  <button
                    type="button"
                    onClick={() => openDetailModal(item)}
                    className="text-left font-display text-[14.5px] font-semibold tracking-tight text-slate-900 dark:text-white hover:text-indigo-600 dark:hover:text-indigo-400 line-clamp-2 transition-colors"
                  >
                    <HighlightText text={item.title} query={searchQuery} />
                  </button>

                  {item.description && (
                    <p className="text-xs text-slate-500 dark:text-slate-400 line-clamp-2 leading-relaxed">
                      {item.description}
                    </p>
                  )}

                  {item.tags.length > 0 && (
                    <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                      {item.tags.slice(0, 4).map((t, i) => (
                        <React.Fragment key={t}>
                          {i > 0 && <span className="mx-1 text-slate-300 dark:text-slate-700">·</span>}
                          <span>
                            #<HighlightText text={t} query={searchQuery} />
                          </span>
                        </React.Fragment>
                      ))}
                    </div>
                  )}

                  <div className="flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400 pt-2.5 mt-1 border-t border-slate-100 dark:border-slate-800/80">
                    <span className="truncate">
                      {col ? col.name : 'Unorganized'} · <span className="tabular-nums">{formatRelativeDate(item.createdAt)}</span>
                    </span>

                    <div className="flex items-center gap-0.5 shrink-0 relative" ref={moveMenuItemId === item.id ? moveMenuRef : undefined}>
                      <button
                        type="button"
                        onClick={() => openEditModal(item)}
                        aria-label={`Edit ${item.title}`}
                        className="p-1.5 rounded-md hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-400 hover:text-slate-900 dark:hover:text-white transition-colors"
                      >
                        <Edit3 className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          setMoveMenuItemId((prev) => (prev === item.id ? null : item.id))
                        }
                        aria-label={`Move ${item.title} to collection`}
                        aria-expanded={moveMenuItemId === item.id}
                        className="p-1.5 rounded-md hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-400 hover:text-slate-900 dark:hover:text-white transition-colors"
                      >
                        <FolderInput className="w-3.5 h-3.5" />
                      </button>
                      {moveMenuItemId === item.id && (
                        <div className="absolute right-0 bottom-8 w-44 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 shadow-xl py-1 z-30 text-xs max-h-48 overflow-y-auto">
                          <button
                            type="button"
                            onClick={() => {
                              setMoveMenuItemId(null);
                              handleMoveToCollection(item, null);
                            }}
                            className={`w-full text-left px-3 py-1.5 hover:bg-slate-100 dark:hover:bg-slate-800 ${
                              item.collectionId === null
                                ? 'font-semibold text-indigo-600 dark:text-indigo-400'
                                : 'text-slate-700 dark:text-slate-300'
                            }`}
                          >
                            Unorganized
                          </button>
                          {collections.map((c) => (
                            <button
                              key={c.id}
                              type="button"
                              onClick={() => {
                                setMoveMenuItemId(null);
                                handleMoveToCollection(item, c.id);
                              }}
                              className={`w-full text-left px-3 py-1.5 truncate hover:bg-slate-100 dark:hover:bg-slate-800 ${
                                item.collectionId === c.id
                                  ? 'font-semibold text-indigo-600 dark:text-indigo-400'
                                  : 'text-slate-700 dark:text-slate-300'
                              }`}
                            >
                              {c.name}
                            </button>
                          ))}
                        </div>
                      )}
                      {canOpen ? (
                        <a
                          href={item.url}
                          target="_blank"
                          rel="noopener noreferrer"
                          aria-label={`Open source of ${item.title}`}
                          className="p-1.5 rounded-md hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-400 hover:text-indigo-600 dark:hover:text-indigo-400 transition-colors"
                        >
                          <ExternalLink className="w-3.5 h-3.5" />
                        </a>
                      ) : (
                        item.imageId && (
                          <button
                            type="button"
                            onClick={() => handleDownloadImage(item)}
                            aria-label={`Download ${item.title}`}
                            className="p-1.5 rounded-md hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-400 hover:text-indigo-600 dark:hover:text-indigo-400 transition-colors"
                          >
                            <Download className="w-3.5 h-3.5" />
                          </button>
                        )
                      )}
                      <button
                        type="button"
                        onClick={() => requestDeleteBookmark(item)}
                        aria-label={`Move ${item.title} to trash`}
                        className="p-1.5 rounded-md hover:bg-red-50 dark:hover:bg-red-950/50 text-slate-400 hover:text-red-600 dark:hover:text-red-400 transition-colors"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
