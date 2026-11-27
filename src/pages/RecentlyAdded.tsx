import React, { useEffect, useMemo, useState } from 'react';
import { Clock } from 'lucide-react';
import { BookmarkCard } from '../components/bookmarks/BookmarkCard';
import { EmptyState } from '../components/common/EmptyState';
import { SkeletonGrid } from '../components/common/SkeletonGrid';
import { useAppActions } from '../components/layout/AppShell';
import { useLibrary } from '../hooks/useLibrary';
import { ViewMode } from '../types';
import { filterAndSortBookmarks, groupBookmarksByDate } from '../utils/search';

export function RecentlyAdded() {
  const { activeBookmarks, collections, settings, loading } = useLibrary();
  const {
    searchQuery,
    openSaveModal,
    openEditModal,
    openDetailModal,
    handleToggleFavorite,
    handleMoveToCollection,
    handleCopyLink,
    handleDownloadImage,
    requestDeleteBookmark,
  } = useAppActions();

  const [viewMode, setViewMode] = useState<ViewMode>(settings.defaultView);

  useEffect(() => {
    setViewMode(settings.defaultView);
  }, [settings.defaultView]);

  const grouped = useMemo(() => {
    const filtered = filterAndSortBookmarks(activeBookmarks, collections, {
      query: searchQuery,
      sortBy: 'newest',
    });
    return groupBookmarksByDate(filtered);
  }, [activeBookmarks, collections, searchQuery]);

  const collectionMap = useMemo(
    () => new Map(collections.map((c) => [c.id, c])),
    [collections]
  );

  return (
    <div className="space-y-7">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-[26px] sm:text-[28px] font-bold text-slate-900 dark:text-white tracking-[-0.025em] leading-tight text-balance">
            Recently Added
          </h1>
          <p className="mt-1.5 text-sm text-slate-500 dark:text-slate-400 leading-relaxed">
            Timeline of your saved links and images grouped by date.
          </p>
        </div>

        <div
          className="inline-flex items-center p-0.5 rounded-xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-[0_1px_2px_rgba(15,23,42,0.03)] self-start sm:self-auto"
          role="group"
          aria-label="Layout view"
        >
          {(['grid', 'list'] as const).map((m) => (
            <button
              key={m}
              type="button"
              onClick={() => setViewMode(m)}
              className={`px-3.5 py-1.5 text-xs font-medium rounded-[10px] capitalize transition-all duration-150 ${
                viewMode === m
                  ? 'bg-slate-100 dark:bg-slate-800 text-indigo-600 dark:text-indigo-400'
                  : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              {m}
            </button>
          ))}
        </div>
      </div>

      {loading ? (
        <SkeletonGrid count={6} />
      ) : grouped.length === 0 ? (
        <EmptyState
          icon={Clock}
          title="No recent items found"
          description="Save links, articles, or images to build your chronological library timeline."
          actionLabel="Save new bookmark"
          onAction={() => openSaveModal()}
        />
      ) : (
        <div className="space-y-8">
          {grouped.map((group) => (
            <section key={group.label} className="space-y-3">
              <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 pb-2">
                <h2 className="font-display text-sm font-semibold text-slate-800 dark:text-slate-200">
                  {group.label}
                </h2>
                <span className="text-xs font-mono tabular-nums text-slate-400 dark:text-slate-500">
                  {group.items.length}
                </span>
              </div>

              {viewMode === 'list' ? (
                <div className="space-y-2.5">
                  {group.items.map((bm) => (
                    <BookmarkCard
                      key={bm.id}
                      bookmark={bm}
                      collection={bm.collectionId ? collectionMap.get(bm.collectionId) : undefined}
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
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-5">
                  {group.items.map((bm) => (
                    <BookmarkCard
                      key={bm.id}
                      bookmark={bm}
                      collection={bm.collectionId ? collectionMap.get(bm.collectionId) : undefined}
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
            </section>
          ))}
        </div>
      )}
    </div>
  );
}
