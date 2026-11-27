import React from 'react';
import { LayoutGrid, List, RotateCcw } from 'lucide-react';
import {
  Collection,
  ContentCategory,
  ItemKind,
  SortOption,
  TagRecord,
  ViewMode,
} from '../../types';

interface FilterBarProps {
  kind?: ItemKind | 'all';
  onKindChange?: (kind: ItemKind | 'all') => void;
  hideKindFilter?: boolean;
  collectionId: string;
  onCollectionChange: (id: string) => void;
  hideCollectionFilter?: boolean;
  category: ContentCategory | 'all';
  onCategoryChange: (cat: ContentCategory | 'all') => void;
  tag: string;
  onTagChange: (tag: string) => void;
  favoritesOnly?: boolean;
  onFavoritesOnlyChange?: (val: boolean) => void;
  hideFavoritesToggle?: boolean;
  sortBy: SortOption;
  onSortChange: (sort: SortOption) => void;
  viewMode?: ViewMode;
  onViewModeChange?: (mode: ViewMode) => void;
  collections: Collection[];
  tags: TagRecord[];
  hasActiveFilters: boolean;
  onClearFilters: () => void;
  resultCount: number;
}

const CATEGORIES: Array<{ value: ContentCategory | 'all'; label: string }> = [
  { value: 'all', label: 'All categories' },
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

export function FilterBar({
  kind = 'all',
  onKindChange,
  hideKindFilter = false,
  collectionId,
  onCollectionChange,
  hideCollectionFilter = false,
  category,
  onCategoryChange,
  tag,
  onTagChange,
  favoritesOnly = false,
  onFavoritesOnlyChange,
  hideFavoritesToggle = false,
  sortBy,
  onSortChange,
  viewMode,
  onViewModeChange,
  collections,
  tags,
  hasActiveFilters,
  onClearFilters,
  resultCount,
}: FilterBarProps) {
  return (
    <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 py-3 border-y border-slate-200/80 dark:border-slate-800/90">
      <div className="flex flex-wrap items-center gap-2">
        {!hideKindFilter && onKindChange && (
          <div
            className="inline-flex items-center p-0.5 rounded-xl bg-slate-100/90 dark:bg-slate-800/80 border border-slate-200/60 dark:border-slate-700/50"
            role="group"
            aria-label="Filter by content type"
          >
            {(['all', 'link', 'image'] as const).map((opt) => (
              <button
                key={opt}
                type="button"
                onClick={() => onKindChange(opt)}
                className={`px-3 py-1.5 text-xs font-medium rounded-[10px] transition-all duration-150 whitespace-nowrap shrink-0 capitalize ${
                  kind === opt
                    ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-[0_1px_2px_rgba(15,23,42,0.06)]'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                {opt === 'all' ? 'All' : opt === 'link' ? 'Links' : 'Images'}
              </button>
            ))}
          </div>
        )}

        {!hideCollectionFilter && (
          <select
            aria-label="Filter by collection"
            value={collectionId}
            onChange={(e) => onCollectionChange(e.target.value)}
            className="px-3 py-1.5 text-xs font-medium rounded-xl bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-slate-800 text-slate-700 dark:text-slate-200 shadow-[0_1px_2px_rgba(15,23,42,0.02)] hover:border-slate-300 dark:hover:border-slate-700 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 transition-colors cursor-pointer"
          >
            <option value="all">All collections</option>
            <option value="unorganized">Unorganized</option>
            {collections.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
        )}

        <select
          aria-label="Filter by category"
          value={category}
          onChange={(e) => onCategoryChange(e.target.value as ContentCategory | 'all')}
          className="px-3 py-1.5 text-xs font-medium rounded-xl bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-slate-800 text-slate-700 dark:text-slate-200 shadow-[0_1px_2px_rgba(15,23,42,0.02)] hover:border-slate-300 dark:hover:border-slate-700 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 transition-colors cursor-pointer"
        >
          {CATEGORIES.map((c) => (
            <option key={c.value} value={c.value}>
              {c.label}
            </option>
          ))}
        </select>

        {tags.length > 0 && (
          <select
            aria-label="Filter by tag"
            value={tag}
            onChange={(e) => onTagChange(e.target.value)}
            className="px-3 py-1.5 text-xs font-medium rounded-xl bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-slate-800 text-slate-700 dark:text-slate-200 shadow-[0_1px_2px_rgba(15,23,42,0.02)] hover:border-slate-300 dark:hover:border-slate-700 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 transition-colors cursor-pointer"
          >
            <option value="all">All tags</option>
            {tags.map((t) => (
              <option key={t.id} value={t.name}>
                #{t.name}
              </option>
            ))}
          </select>
        )}

        {!hideFavoritesToggle && onFavoritesOnlyChange && (
          <button
            type="button"
            onClick={() => onFavoritesOnlyChange(!favoritesOnly)}
            aria-pressed={favoritesOnly}
            className={`px-3 py-1.5 text-xs font-medium rounded-xl border transition-all duration-150 whitespace-nowrap shrink-0 ${
              favoritesOnly
                ? 'bg-amber-50 dark:bg-amber-950/50 border-amber-300 dark:border-amber-700 text-amber-800 dark:text-amber-200 shadow-2xs'
                : 'bg-white dark:bg-slate-900 border-slate-200/90 dark:border-slate-800 text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white hover:border-slate-300 dark:hover:border-slate-700 shadow-[0_1px_2px_rgba(15,23,42,0.02)]'
            }`}
          >
            Favorites only
          </button>
        )}

        {hasActiveFilters && (
          <button
            type="button"
            onClick={onClearFilters}
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium text-indigo-600 dark:text-indigo-400 hover:text-indigo-700 dark:hover:text-indigo-300 rounded-lg hover:bg-indigo-50/70 dark:hover:bg-indigo-950/40 transition-colors whitespace-nowrap shrink-0"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            Clear filters
          </button>
        )}
      </div>

      <div className="flex items-center justify-between sm:justify-end gap-3 shrink-0">
        <span className="text-xs font-mono text-slate-500 dark:text-slate-400 tabular-nums whitespace-nowrap">
          {resultCount} {resultCount === 1 ? 'item' : 'items'}
        </span>

        <select
          aria-label="Sort bookmarks"
          value={sortBy}
          onChange={(e) => onSortChange(e.target.value as SortOption)}
          className="px-3 py-1.5 text-xs font-medium rounded-xl bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-slate-800 text-slate-700 dark:text-slate-200 shadow-[0_1px_2px_rgba(15,23,42,0.02)] hover:border-slate-300 dark:hover:border-slate-700 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 transition-colors cursor-pointer"
        >
          <option value="newest">Newest first</option>
          <option value="oldest">Oldest first</option>
          <option value="alpha-asc">Alphabetical A–Z</option>
          <option value="alpha-desc">Alphabetical Z–A</option>
          <option value="updated">Recently updated</option>
        </select>

        {viewMode && onViewModeChange && (
          <div
            className="inline-flex items-center p-0.5 rounded-xl border border-slate-200/90 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-[0_1px_2px_rgba(15,23,42,0.02)]"
            role="group"
            aria-label="Switch layout view"
          >
            <button
              type="button"
              onClick={() => onViewModeChange('grid')}
              aria-label="Grid view"
              aria-pressed={viewMode === 'grid'}
              className={`p-1.5 rounded-[10px] transition-all duration-150 ${
                viewMode === 'grid'
                  ? 'bg-slate-100 dark:bg-slate-800 text-indigo-600 dark:text-indigo-400'
                  : 'text-slate-400 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200'
              }`}
            >
              <LayoutGrid className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => onViewModeChange('list')}
              aria-label="List view"
              aria-pressed={viewMode === 'list'}
              className={`p-1.5 rounded-[10px] transition-all duration-150 ${
                viewMode === 'list'
                  ? 'bg-slate-100 dark:bg-slate-800 text-indigo-600 dark:text-indigo-400'
                  : 'text-slate-400 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200'
              }`}
            >
              <List className="w-4 h-4" />
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
