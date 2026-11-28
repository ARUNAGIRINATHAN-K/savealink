import React from 'react';
import {
  AlertCircle,
  Cloud,
  CloudOff,
  Menu,
  Plus,
  RefreshCw,
  Search,
  X,
} from 'lucide-react';
import { useLibrary } from '../../hooks/useLibrary';

interface TopBarProps {
  searchQuery: string;
  onSearchQueryChange: (q: string) => void;
  onOpenGlobalSearch: () => void;
  onOpenSaveModal: () => void;
  onOpenMobileNav: () => void;
}

export function TopBar({
  searchQuery,
  onSearchQueryChange,
  onOpenGlobalSearch,
  onOpenSaveModal,
  onOpenMobileNav,
}: TopBarProps) {
  const { syncStatus, syncNow } = useLibrary();

  const renderSyncPill = () => {
    switch (syncStatus.state) {
      case 'syncing':
        return (
          <span
            className="hidden sm:inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-medium bg-indigo-50 text-indigo-700 border border-indigo-200/80"
            title="Syncing with Supabase cloud"
          >
            <RefreshCw className="w-3.5 h-3.5 animate-spin" />
            Syncing
          </span>
        );
      case 'pending':
        return (
          <button
            type="button"
            onClick={() => void syncNow()}
            title="Pending local changes — click to sync now"
            className="hidden sm:inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-medium bg-amber-50 text-amber-800 border border-amber-200 hover:bg-amber-100 transition-colors"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            Pending ({syncStatus.pendingCount})
          </button>
        );
      case 'failed':
        return (
          <button
            type="button"
            onClick={() => void syncNow()}
            title={syncStatus.lastError ?? 'Cloud sync failed — click to retry'}
            className="hidden sm:inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-medium bg-red-50 text-red-700 border border-red-200 hover:bg-red-100 transition-colors"
          >
            <AlertCircle className="w-3.5 h-3.5" />
            Sync error
          </button>
        );
      case 'offline':
        return (
          <span
            className="hidden sm:inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-medium bg-slate-100 text-slate-600 border border-slate-200"
            title="Offline — changes are cached locally and will sync when back online"
          >
            <CloudOff className="w-3.5 h-3.5" />
            Offline
          </span>
        );
      case 'unconfigured':
        return (
          <span
            className="hidden sm:inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-medium bg-slate-100 text-slate-600 border border-slate-200"
            title="Supabase environment variables not configured — using local IndexedDB"
          >
            <CloudOff className="w-3.5 h-3.5" />
            Local only
          </span>
        );
      case 'synced':
      default:
        return (
          <button
            type="button"
            onClick={() => void syncNow()}
            title="Synced with Supabase cloud — click to refresh"
            className="hidden sm:inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-medium bg-emerald-50 text-emerald-700 border border-emerald-200/80 hover:bg-emerald-100/70 transition-colors"
          >
            <Cloud className="w-3.5 h-3.5" />
            Synced
          </button>
        );
    }
  };

  return (
    <header className="sticky top-0 z-30 h-15 bg-[#FAFAFA]/85 dark:bg-slate-950/85 backdrop-blur-md border-b border-slate-200/75 dark:border-slate-800 px-4 sm:px-6 lg:px-8 flex items-center justify-between gap-3 sm:gap-6">
      <div className="flex items-center gap-2.5 sm:gap-3 flex-1 min-w-0">
        <button
          type="button"
          onClick={onOpenMobileNav}
          aria-label="Open navigation menu"
          className="md:hidden w-10 h-10 flex items-center justify-center -ml-2 rounded-xl text-slate-600 dark:text-slate-300 hover:bg-slate-200/60 dark:hover:bg-slate-800 transition-colors shrink-0"
        >
          <Menu className="w-5 h-5" />
        </button>

        <div className="relative flex-1 max-w-xl">
          <Search
            className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
            aria-hidden="true"
          />
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => onSearchQueryChange(e.target.value)}
            placeholder="Search links, images, tags, notes..."
            aria-label="Search library"
            className="w-full pl-10 pr-20 py-2 text-sm rounded-xl bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-slate-800 shadow-[0_1px_2px_rgba(15,23,42,0.03)] hover:border-slate-300 dark:hover:border-slate-700 focus:border-indigo-500 dark:focus:border-indigo-500 text-slate-900 dark:text-white placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/15 transition-all duration-150"
          />
          <div className="absolute right-2.5 top-1/2 -translate-y-1/2 flex items-center gap-1">
            {searchQuery && (
              <button
                type="button"
                onClick={() => onSearchQueryChange('')}
                aria-label="Clear search"
                className="p-1 rounded-md text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
            <button
              type="button"
              onClick={onOpenGlobalSearch}
              aria-label="Open quick search palette (Ctrl+K)"
              title="Quick search (Ctrl/Cmd + K)"
              className="hidden sm:inline-flex items-center px-1.5 py-0.5 text-[11px] font-mono rounded-md bg-slate-50 dark:bg-slate-800 border border-slate-200/80 dark:border-slate-700 text-slate-500 dark:text-slate-400 hover:border-indigo-400 hover:text-indigo-600 dark:hover:text-indigo-400 transition-colors"
            >
              ⌘K
            </button>
          </div>
        </div>
      </div>

      <div className="flex items-center gap-2.5 shrink-0">
        {renderSyncPill()}

        <button
          type="button"
          onClick={onOpenSaveModal}
          className="inline-flex items-center gap-1.5 min-h-[38px] px-3.5 py-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 active:scale-[0.98] dark:bg-indigo-500 dark:hover:bg-indigo-400 text-white text-xs sm:text-sm font-medium shadow-[0_1px_2px_rgba(79,70,229,0.25)] transition-all duration-150 whitespace-nowrap shrink-0"
        >
          <Plus className="w-4 h-4" />
          <span className="hidden sm:inline">Add bookmark</span>
          <span className="sm:hidden">Save</span>
        </button>
      </div>
    </header>
  );
}
