import React, { useMemo } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowRight,
  Bookmark as BookmarkIcon,
  FolderOpen,
  Image as ImageIcon,
  Link2,
  Plus,
  Star,
  X,
} from 'lucide-react';
import { useLibrary } from '../hooks/useLibrary';
import { formatRelativeDate } from '../utils/format';
import { BookmarkCollectionView } from '../components/bookmarks/BookmarkCollectionView';
import { BookmarkImage } from '../components/common/BookmarkImage';
import { useAppActions } from '../components/layout/AppShell';

export function Dashboard() {
  const { activeBookmarks, collections, settings, updateSettings } = useLibrary();
  const { openSaveModal, openCollectionModal, openDetailModal } = useAppActions();

  const stats = useMemo(() => {
    const links = activeBookmarks.filter((b) => b.kind === 'link').length;
    const images = activeBookmarks.filter((b) => b.kind === 'image').length;
    const favorites = activeBookmarks.filter((b) => b.isFavorite).length;
    return {
      total: activeBookmarks.length,
      links,
      images,
      collections: collections.length,
      favorites,
    };
  }, [activeBookmarks, collections]);

  const collectionCounts = useMemo(() => {
    const map = new Map<string, number>();
    for (const bm of activeBookmarks) {
      if (bm.collectionId) {
        map.set(bm.collectionId, (map.get(bm.collectionId) ?? 0) + 1);
      }
    }
    return map;
  }, [activeBookmarks]);

  const recentlySaved = useMemo(() => {
    return activeBookmarks
      .slice()
      .sort((a, b) => b.createdAt - a.createdAt)
      .slice(0, 4);
  }, [activeBookmarks]);

  return (
    <div className="space-y-9">
      <section className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-[26px] sm:text-[30px] font-bold text-slate-900 dark:text-white tracking-[-0.025em] leading-tight text-balance">
            Save what matters.
          </h1>
          <p className="mt-1.5 text-sm text-slate-500 dark:text-slate-400 leading-relaxed">
            Everything you love online, organized privately in your personal library.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={() => openSaveModal({ mode: 'upload' })}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs sm:text-sm font-medium rounded-xl border border-slate-200/90 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 hover:border-slate-300 dark:hover:border-slate-700 hover:bg-slate-50/70 dark:hover:bg-slate-800/80 shadow-[0_1px_2px_rgba(15,23,42,0.03)] transition-all duration-150 whitespace-nowrap"
          >
            <ImageIcon className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
            Upload image
          </button>
          <button
            type="button"
            onClick={() => openSaveModal({ mode: 'link' })}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs sm:text-sm font-medium rounded-xl bg-indigo-600 hover:bg-indigo-700 active:scale-[0.98] dark:bg-indigo-500 dark:hover:bg-indigo-400 text-white shadow-[0_1px_2px_rgba(79,70,229,0.25)] transition-all duration-150 whitespace-nowrap"
          >
            <Plus className="w-4 h-4" />
            Save bookmark
          </button>
        </div>
      </section>

      {!settings.onboardingDismissed && (
        <div className="flex items-start justify-between gap-4 px-5 py-4 rounded-2xl bg-white dark:bg-slate-900/90 border border-indigo-200/80 dark:border-indigo-900/60 shadow-[0_1px_2px_rgba(79,70,229,0.05)] text-sm">
          <div className="space-y-1">
            <p className="font-display text-sm font-semibold text-slate-900 dark:text-white">
              Instant local workspace — no sign-in required
            </p>
            <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
              Press <kbd className="font-mono text-[11px] px-1.5 py-0.5 rounded-md bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300">⌘/Ctrl+N</kbd> to save a link or image, or{' '}
              <kbd className="font-mono text-[11px] px-1.5 py-0.5 rounded-md bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300">⌘/Ctrl+K</kbd> to search anywhere. Export a JSON backup anytime in Settings.
            </p>
          </div>
          <button
            type="button"
            onClick={() => void updateSettings({ onboardingDismissed: true })}
            aria-label="Dismiss workspace tip"
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      <section
        aria-label="Library overview metrics"
        className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 shadow-[0_1px_2px_rgba(15,23,42,0.03)] grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 divide-y sm:divide-y-0 sm:divide-x divide-slate-100 dark:divide-slate-800/80 overflow-hidden"
      >
        {[
          { label: 'Total Saved', value: stats.total, icon: BookmarkIcon, to: '/all' },
          { label: 'Links', value: stats.links, icon: Link2, to: '/links' },
          { label: 'Images', value: stats.images, icon: ImageIcon, to: '/images' },
          { label: 'Collections', value: stats.collections, icon: FolderOpen, to: '/collections' },
          { label: 'Favorites', value: stats.favorites, icon: Star, to: '/favorites' },
        ].map((metric) => {
          const Icon = metric.icon;
          return (
            <Link
              key={metric.label}
              to={metric.to}
              className="group px-5 py-4 hover:bg-slate-50/80 dark:hover:bg-slate-800/40 transition-colors flex flex-col justify-between"
            >
              <div className="flex items-center justify-between text-xs font-medium text-slate-500 dark:text-slate-400">
                <span>{metric.label}</span>
                <Icon className="w-4 h-4 text-slate-300 dark:text-slate-600 group-hover:text-indigo-600 dark:group-hover:text-indigo-400 transition-colors" />
              </div>
              <div
                className="mt-2 font-display text-2xl font-bold tracking-tight text-slate-900 dark:text-white tabular-nums"
                data-testid={`stat-${metric.label.toLowerCase().replace(/\s+/g, '-')}`}
              >
                {metric.value}
              </div>
            </Link>
          );
        })}
      </section>

      <section className="space-y-3.5">
        <div className="flex items-center justify-between">
          <h2 className="font-display text-[15px] font-semibold tracking-tight text-slate-900 dark:text-white">
            Collection shortcuts
          </h2>
          <div className="flex items-center gap-4">
            <button
              type="button"
              onClick={() => openCollectionModal()}
              className="text-xs font-medium text-indigo-600 dark:text-indigo-400 hover:text-indigo-700 dark:hover:text-indigo-300 transition-colors"
            >
              + New collection
            </button>
            <Link
              to="/collections"
              className="inline-flex items-center gap-1 text-xs font-medium text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white transition-colors"
            >
              View all
              <ArrowRight className="w-3.5 h-3.5" />
            </Link>
          </div>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-8 gap-3">
          {collections.slice(0, 8).map((col) => {
            const count = collectionCounts.get(col.id) ?? 0;
            return (
              <Link
                key={col.id}
                to={`/collections/${col.id}`}
                className="group px-3.5 py-3 rounded-xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700 shadow-[0_1px_2px_rgba(15,23,42,0.02)] hover:shadow-[0_6px_16px_-6px_rgba(15,23,42,0.08)] hover:-translate-y-0.5 transition-all duration-150 flex flex-col gap-2"
              >
                <div className="flex items-center justify-between">
                  <span
                    className="w-2.5 h-2.5 rounded-full shrink-0"
                    style={{ backgroundColor: col.color }}
                    aria-hidden="true"
                  />
                  <span className="text-[11px] font-mono tabular-nums text-slate-400 dark:text-slate-500">
                    {count}
                  </span>
                </div>
                <span className="text-xs font-semibold text-slate-800 dark:text-slate-200 group-hover:text-indigo-600 dark:group-hover:text-indigo-400 truncate transition-colors">
                  {col.name}
                </span>
              </Link>
            );
          })}
        </div>
      </section>

      {recentlySaved.length > 0 && (
        <section className="space-y-3.5">
          <div className="flex items-center justify-between">
            <h2 className="font-display text-[15px] font-semibold tracking-tight text-slate-900 dark:text-white">
              Recently saved
            </h2>
            <Link
              to="/recent"
              className="inline-flex items-center gap-1 text-xs font-medium text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white transition-colors"
            >
              Timeline
              <ArrowRight className="w-3.5 h-3.5" />
            </Link>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
            {recentlySaved.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => openDetailModal(item)}
                className="group text-left flex items-center gap-3 p-2.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700 shadow-[0_1px_2px_rgba(15,23,42,0.02)] hover:shadow-[0_6px_16px_-6px_rgba(15,23,42,0.08)] transition-all duration-150"
              >
                <div className="w-14 h-11 rounded-lg overflow-hidden bg-slate-50 dark:bg-slate-800 shrink-0 border border-slate-200/60 dark:border-slate-700/60">
                  <BookmarkImage
                    bookmark={item}
                    className="w-full h-full object-cover group-hover:scale-[1.04] transition-transform duration-200"
                  />
                </div>
                <div className="min-w-0 flex-1">
                  <p className="text-[13px] font-semibold tracking-tight text-slate-900 dark:text-white truncate group-hover:text-indigo-600 dark:group-hover:text-indigo-400 transition-colors">
                    {item.title}
                  </p>
                  <p className="font-mono text-[11px] text-slate-400 dark:text-slate-500 truncate mt-0.5">
                    {item.domain || item.kind} · {formatRelativeDate(item.createdAt)}
                  </p>
                </div>
              </button>
            ))}
          </div>
        </section>
      )}

      <div className="space-y-4">
        <h2 className="font-display text-[15px] font-semibold tracking-tight text-slate-900 dark:text-white">
          Your library
        </h2>
        <BookmarkCollectionView />
      </div>
    </div>
  );
}
