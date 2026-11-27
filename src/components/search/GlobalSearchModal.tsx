import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Clock, ExternalLink, Search, Star, X } from 'lucide-react';
import { useLibrary } from '../../hooks/useLibrary';
import { Bookmark } from '../../types';
import { filterAndSortBookmarks } from '../../utils/search';
import { isSafeHttpUrl } from '../../utils/url';
import { HighlightText } from '../common/HighlightText';

interface GlobalSearchModalProps {
  open: boolean;
  onClose: () => void;
  onSelectBookmark: (bookmark: Bookmark) => void;
}

export function GlobalSearchModal({
  open,
  onClose,
  onSelectBookmark,
}: GlobalSearchModalProps) {
  const { activeBookmarks, collections, tags, settings, recordRecentSearch } = useLibrary();
  const [query, setQuery] = useState('');
  const [selectedIndex, setSelectedIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);
  const itemRefs = useRef<Array<HTMLDivElement | null>>([]);

  useEffect(() => {
    if (open) {
      setQuery('');
      setSelectedIndex(0);
      setTimeout(() => inputRef.current?.focus(), 20);
    }
  }, [open]);

  const results = useMemo(() => {
    if (!query.trim()) {
      return activeBookmarks
        .slice()
        .sort((a, b) => b.updatedAt - a.updatedAt)
        .slice(0, 8);
    }
    return filterAndSortBookmarks(activeBookmarks, collections, {
      query,
      sortBy: 'newest',
    }).slice(0, 15);
  }, [activeBookmarks, collections, query]);

  const activeTags = useMemo(() => {
    const used = new Set<string>();
    for (const bm of activeBookmarks) {
      for (const t of bm.tags) used.add(t);
    }
    return tags.filter((t) => used.has(t.name));
  }, [activeBookmarks, tags]);

  useEffect(() => {
    setSelectedIndex(0);
  }, [query]);

  useEffect(() => {
    if (!open) return;
    itemRefs.current[selectedIndex]?.scrollIntoView({ block: 'nearest' });
  }, [open, selectedIndex]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      } else if (e.key === 'ArrowDown') {
        e.preventDefault();
        setSelectedIndex((prev) => Math.min(prev + 1, Math.max(0, results.length - 1)));
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        setSelectedIndex((prev) => Math.max(0, prev - 1));
      } else if (e.key === 'Enter' && results[selectedIndex]) {
        e.preventDefault();
        if (query.trim()) void recordRecentSearch(query.trim());
        onSelectBookmark(results[selectedIndex]);
        onClose();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, results, selectedIndex, query, onSelectBookmark, onClose, recordRecentSearch]);

  if (!open) return null;

  const collectionMap = new Map(collections.map((c) => [c.id, c]));

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center pt-[10vh] p-4 bg-slate-950/55 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-label="Global search"
      onClick={onClose}
    >
      <div
        className="w-full max-w-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center gap-3 px-4 py-3.5 border-b border-slate-200 dark:border-slate-800">
          <Search className="w-5 h-5 text-indigo-600 dark:text-indigo-400 shrink-0" />
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search titles, URLs, domains, notes, tags, or collections..."
            aria-label="Search all bookmarks and images"
            className="flex-1 bg-transparent text-sm text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none"
          />
          {query && (
            <button
              type="button"
              onClick={() => setQuery('')}
              aria-label="Clear search query"
              className="p-1 rounded-md text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
            >
              <X className="w-4 h-4" />
            </button>
          )}
          <button
            type="button"
            onClick={onClose}
            className="px-2 py-1 text-[11px] font-mono rounded border border-slate-200 dark:border-slate-700 text-slate-500 dark:text-slate-400 hover:bg-slate-50 dark:hover:bg-slate-800"
          >
            Esc
          </button>
        </div>

        {!query.trim() && (settings.recentSearches.length > 0 || activeTags.length > 0) && (
          <div className="px-4 py-2.5 bg-slate-50 dark:bg-slate-950/50 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center gap-2 text-xs">
            {settings.recentSearches.length > 0 && (
              <div className="flex flex-wrap items-center gap-1.5 mr-3">
                <span className="text-slate-400 inline-flex items-center gap-1">
                  <Clock className="w-3 h-3" />
                  Recent:
                </span>
                {settings.recentSearches.map((recent) => (
                  <button
                    key={recent}
                    type="button"
                    onClick={() => setQuery(recent)}
                    className="px-2 py-0.5 rounded bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:border-indigo-400"
                  >
                    {recent}
                  </button>
                ))}
              </div>
            )}
            {activeTags.slice(0, 5).map((tag) => (
              <button
                key={tag.id}
                type="button"
                onClick={() => setQuery(tag.name)}
                className="text-indigo-600 dark:text-indigo-400 hover:underline"
              >
                #{tag.name}
              </button>
            ))}
          </div>
        )}

        <div className="max-h-[55vh] overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800/80">
          {results.length === 0 ? (
            <div className="py-12 px-6 text-center space-y-2">
              <p className="text-sm font-medium text-slate-800 dark:text-slate-200">
                No matches for “{query}”
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Try searching a domain, tag, collection name, or note keyword.
              </p>
            </div>
          ) : (
            results.map((item, idx) => {
              const col = item.collectionId ? collectionMap.get(item.collectionId) : undefined;
              const active = idx === selectedIndex;
              const canOpen =
                isSafeHttpUrl(item.url) && !item.url.startsWith('savealink-image://');
              return (
                <div
                  key={item.id}
                  ref={(el) => {
                    itemRefs.current[idx] = el;
                  }}
                  className={`flex items-center justify-between gap-3 px-4 py-3 transition-colors ${
                    active
                      ? 'bg-indigo-50/80 dark:bg-indigo-950/40'
                      : 'hover:bg-slate-50 dark:hover:bg-slate-800/50'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => {
                      if (query.trim()) void recordRecentSearch(query.trim());
                      onSelectBookmark(item);
                      onClose();
                    }}
                    className="flex-1 min-w-0 text-left"
                  >
                    <div className="flex items-center gap-2">
                      <span className="font-display text-sm font-semibold text-slate-900 dark:text-white truncate">
                        <HighlightText text={item.title} query={query} />
                      </span>
                      {item.isFavorite && (
                        <Star className="w-3.5 h-3.5 text-amber-500 fill-amber-500 shrink-0" />
                      )}
                    </div>
                    <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400 mt-0.5 truncate">
                      <span className="font-mono text-[11px] truncate max-w-[200px]">
                        <HighlightText text={item.domain || item.kind} query={query} />
                      </span>
                      {col && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span>
                            <HighlightText text={col.name} query={query} />
                          </span>
                        </>
                      )}
                      {item.tags.length > 0 && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="truncate">
                            {item.tags.slice(0, 3).map((t) => `#${t}`).join(' ')}
                          </span>
                        </>
                      )}
                    </div>
                  </button>

                  {canOpen && (
                    <a
                      href={item.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      aria-label={`Open ${item.title} in new tab`}
                      className="p-2 rounded-lg text-slate-400 hover:text-indigo-600 dark:hover:text-indigo-400 hover:bg-white dark:hover:bg-slate-800 shrink-0"
                    >
                      <ExternalLink className="w-4 h-4" />
                    </a>
                  )}
                </div>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
}
