import React, { useEffect, useMemo, useState } from 'react';
import { Bookmark as BookmarkIcon, Plus } from 'lucide-react';
import { useLibrary } from '../../hooks/useLibrary';
import { ContentCategory, ItemKind, SortOption, ViewMode } from '../../types';
import { filterAndSortBookmarks } from '../../utils/search';
import { EmptyState } from '../common/EmptyState';
import { SkeletonGrid } from '../common/SkeletonGrid';
import { useAppActions } from '../layout/AppShell';
import { BookmarkCard } from './BookmarkCard';
import { FilterBar } from './FilterBar';

interface BookmarkCollectionViewProps {
  title?: string;
  subtitle?: string;
  fixedKind?: ItemKind;
  fixedCollectionId?: string;
  fixedFavoritesOnly?: boolean;
  hideKindFilter?: boolean;
  hideCollectionFilter?: boolean;
  hideFavoritesToggle?: boolean;
  emptyTitle?: string;
  emptyDescription?: string;
}

export function BookmarkCollectionView({
  title,
  subtitle,
  fixedKind,
  fixedCollectionId,
  fixedFavoritesOnly,
  hideKindFilter = false,
  hideCollectionFilter = false,
  hideFavoritesToggle = false,
  emptyTitle = 'No saved items match your filters',
  emptyDescription = 'Save a new website link or image, or clear active filters to view your library.',
}: BookmarkCollectionViewProps) {
  const { activeBookmarks, collections, tags, settings, loading } = useLibrary();
  const {
    searchQuery,
    setSearchQuery,
    openSaveModal,
    openEditModal,
    openDetailModal,
    handleToggleFavorite,
    handleMoveToCollection,
    handleCopyLink,
    handleDownloadImage,
    requestDeleteBookmark,
  } = useAppActions();

  const [kind, setKind] = useState<ItemKind | 'all'>(fixedKind ?? 'all');
  const [collectionId, setCollectionId] = useState<string>(fixedCollectionId ?? 'all');
  const [category, setCategory] = useState<ContentCategory | 'all'>('all');
  const [tag, setTag] = useState<string>('all');
  const [favoritesOnly, setFavoritesOnly] = useState<boolean>(fixedFavoritesOnly ?? false);
  const [sortBy, setSortBy] = useState<SortOption>(settings.defaultSort);
  const [viewMode, setViewMode] = useState<ViewMode>(settings.defaultView);

  useEffect(() => {
    setSortBy(settings.defaultSort);
  }, [settings.defaultSort]);

  useEffect(() => {
    setViewMode(settings.defaultView);
  }, [settings.defaultView]);

  const effectiveKind = fixedKind ?? kind;
  const effectiveCollectionId = fixedCollectionId ?? collectionId;
  const effectiveFavorites = fixedFavoritesOnly ?? favoritesOnly;

  const activeTags = useMemo(() => {
    const used = new Set<string>();
    for (const bm of activeBookmarks) {
      if (fixedKind && bm.kind !== fixedKind) continue;
      if (fixedCollectionId) {
        if (fixedCollectionId === 'unorganized' && bm.collectionId !== null) continue;
        if (fixedCollectionId !== 'unorganized' && bm.collectionId !== fixedCollectionId) continue;
      }
      if (fixedFavoritesOnly && !bm.isFavorite) continue;
      for (const t of bm.tags) used.add(t);
    }
    return tags.filter((t) => used.has(t.name));
  }, [activeBookmarks, tags, fixedKind, fixedCollectionId, fixedFavoritesOnly]);

  const filtered = useMemo(() => {
    return filterAndSortBookmarks(activeBookmarks, collections, {
      query: searchQuery,
      kind: effectiveKind,
      collectionId: effectiveCollectionId,
      category,
      tag,
      favoritesOnly: effectiveFavorites,
      sortBy,
    });
  }, [
    activeBookmarks,
    collections,
    searchQuery,
    effectiveKind,
    effectiveCollectionId,
    category,
    tag,
    effectiveFavorites,
    sortBy,
  ]);

  const hasActiveFilters =
    Boolean(searchQuery.trim()) ||
    (!fixedKind && kind !== 'all') ||
    (!fixedCollectionId && collectionId !== 'all') ||
    category !== 'all' ||
    tag !== 'all' ||
    (!fixedFavoritesOnly && favoritesOnly);

  const handleClearFilters = () => {
    setSearchQuery('');
    if (!fixedKind) setKind('all');
    if (!fixedCollectionId) setCollectionId('all');
    setCategory('all');
    setTag('all');
    if (!fixedFavoritesOnly) setFavoritesOnly(false);
  };

  const collectionMap = useMemo(
    () => new Map(collections.map((c) => [c.id, c])),
    [collections]
  );

  return (
    <section className="space-y-5">
      {(title || subtitle) && (
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
          <div>
            {title && (
              <h1 className="font-display text-[26px] sm:text-[28px] font-bold text-slate-900 dark:text-white tracking-[-0.025em] leading-tight text-balance">
                {title}
              </h1>
            )}
            {subtitle && (
              <p className="mt-1.5 text-sm text-slate-500 dark:text-slate-400 leading-relaxed">
                {subtitle}
              </p>
            )}
          </div>
        </div>
      )}

      <FilterBar
        kind={effectiveKind}
        onKindChange={fixedKind ? undefined : setKind}
        hideKindFilter={hideKindFilter}
        collectionId={effectiveCollectionId}
        onCollectionChange={setCollectionId}
        hideCollectionFilter={hideCollectionFilter}
        category={category}
        onCategoryChange={setCategory}
        tag={tag}
        onTagChange={setTag}
        favoritesOnly={effectiveFavorites}
        onFavoritesOnlyChange={fixedFavoritesOnly ? undefined : setFavoritesOnly}
        hideFavoritesToggle={hideFavoritesToggle}
        sortBy={sortBy}
        onSortChange={setSortBy}
        viewMode={viewMode}
        onViewModeChange={setViewMode}
        collections={collections}
        tags={activeTags}
        hasActiveFilters={hasActiveFilters}
        onClearFilters={handleClearFilters}
        resultCount={filtered.length}
      />

      {loading ? (
        <SkeletonGrid count={6} />
      ) : filtered.length === 0 ? (
        <EmptyState
          icon={BookmarkIcon}
          title={emptyTitle}
          description={emptyDescription}
          actionLabel="Save new bookmark"
          onAction={() =>
            openSaveModal({
              defaultCollectionId:
                fixedCollectionId && fixedCollectionId !== 'unorganized'
                  ? fixedCollectionId
                  : null,
            })
          }
          secondaryLabel={hasActiveFilters ? 'Clear all filters' : undefined}
          onSecondaryAction={hasActiveFilters ? handleClearFilters : undefined}
        />
      ) : viewMode === 'list' ? (
        <div className="space-y-2.5" data-testid="bookmarks-list">
          {filtered.map((bookmark) => (
            <BookmarkCard
              key={bookmark.id}
              bookmark={bookmark}
              collection={
                bookmark.collectionId ? collectionMap.get(bookmark.collectionId) : undefined
              }
              collections={collections}
              viewMode="list"
              density={settings.cardDensity}
              searchQuery={searchQuery}
              onOpenDetail={openDetailModal}
              onEdit={openEditModal}
              onToggleFavorite={handleToggleFavorite}
              onMoveToCollection={handleMoveToCollection}
              onCopyLink={handleCopyLink}
              onDownloadImage={handleDownloadImage}
              onDelete={requestDeleteBookmark}
            />
          ))}
        </div>
      ) : (
        <div
          className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-5"
          data-testid="bookmarks-grid"
        >
          {filtered.map((bookmark) => (
            <BookmarkCard
              key={bookmark.id}
              bookmark={bookmark}
              collection={
                bookmark.collectionId ? collectionMap.get(bookmark.collectionId) : undefined
              }
              collections={collections}
              viewMode="grid"
              density={settings.cardDensity}
              searchQuery={searchQuery}
              onOpenDetail={openDetailModal}
              onEdit={openEditModal}
              onToggleFavorite={handleToggleFavorite}
              onMoveToCollection={handleMoveToCollection}
              onCopyLink={handleCopyLink}
              onDownloadImage={handleDownloadImage}
              onDelete={requestDeleteBookmark}
            />
          ))}
        </div>
      )}

      {!loading && filtered.length > 0 && (
        <div className="pt-2 flex justify-center sm:hidden">
          <button
            type="button"
            onClick={() => openSaveModal()}
            className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200"
          >
            <Plus className="w-4 h-4" />
            Save another item
          </button>
        </div>
      )}
    </section>
  );
}
