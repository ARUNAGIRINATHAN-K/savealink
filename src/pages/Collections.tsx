import React, { useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft, Edit3, FolderOpen, Plus, Trash2 } from 'lucide-react';
import { BookmarkCollectionView } from '../components/bookmarks/BookmarkCollectionView';
import { ConfirmDialog } from '../components/common/ConfirmDialog';
import { EmptyState } from '../components/common/EmptyState';
import { SkeletonGrid } from '../components/common/SkeletonGrid';
import { useAppActions } from '../components/layout/AppShell';
import { useLibrary } from '../hooks/useLibrary';
import { useToast } from '../hooks/useToast';
import { Collection } from '../types';
import { isSafeHttpUrl } from '../utils/url';

export function Collections() {
  const { id } = useParams<{ id?: string }>();
  const navigate = useNavigate();
  const { activeBookmarks, collections, loading, deleteCollection } = useLibrary();
  const { openCollectionModal, openSaveModal } = useAppActions();
  const { showToast } = useToast();

  const [deletingTarget, setDeletingTarget] = useState<Collection | null>(null);
  const [deleteStrategy, setDeleteStrategy] = useState<'move-to-unorganized' | 'trash-bookmarks'>(
    'move-to-unorganized'
  );

  const countByCollection = useMemo(() => {
    const map = new Map<string, number>();
    let unorganized = 0;
    for (const bm of activeBookmarks) {
      if (bm.collectionId) {
        map.set(bm.collectionId, (map.get(bm.collectionId) ?? 0) + 1);
      } else {
        unorganized++;
      }
    }
    return { map, unorganized };
  }, [activeBookmarks]);

  const activeCollection = id ? collections.find((c) => c.id === id) : undefined;

  if (id === 'unorganized') {
    return (
      <div className="space-y-5">
        <div className="flex items-center gap-3">
          <Link
            to="/collections"
            className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white"
          >
            <ArrowLeft className="w-4 h-4" />
            All collections
          </Link>
        </div>
        <BookmarkCollectionView
          title="Unorganized"
          subtitle="Bookmarks not currently assigned to any collection."
          fixedCollectionId="unorganized"
          hideCollectionFilter
          emptyTitle="No unorganized bookmarks"
          emptyDescription="All of your saved items are neatly organized into collections."
        />
      </div>
    );
  }

  if (id && activeCollection) {
    return (
      <div className="space-y-6">
        <div className="flex items-center justify-between gap-4">
          <Link
            to="/collections"
            className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white"
          >
            <ArrowLeft className="w-4 h-4" />
            All collections
          </Link>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => openCollectionModal(activeCollection)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
            >
              <Edit3 className="w-3.5 h-3.5" />
              Edit collection
            </button>
            <button
              type="button"
              onClick={() => {
                setDeleteStrategy('move-to-unorganized');
                setDeletingTarget(activeCollection);
              }}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-red-200 dark:border-red-900 text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/50"
            >
              <Trash2 className="w-3.5 h-3.5" />
              Delete
            </button>
          </div>
        </div>

        <div className="rounded-2xl overflow-hidden bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 shadow-[0_1px_2px_rgba(15,23,42,0.03)]">
          {activeCollection.coverImage && isSafeHttpUrl(activeCollection.coverImage) && (
            <div className="h-36 sm:h-44 w-full overflow-hidden border-b border-slate-200/80 dark:border-slate-800">
              <img
                src={activeCollection.coverImage}
                alt={activeCollection.name}
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover"
              />
            </div>
          )}
          <div className="p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="space-y-1">
              <div className="flex items-center gap-2.5">
                <span
                  className="w-3 h-3 rounded-full shrink-0"
                  style={{ backgroundColor: activeCollection.color }}
                  aria-hidden="true"
                />
                <h1 className="font-display text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
                  {activeCollection.name}
                </h1>
              </div>
              {activeCollection.description && (
                <p className="text-sm text-slate-500 dark:text-slate-400 leading-relaxed">
                  {activeCollection.description}
                </p>
              )}
            </div>

            <button
              type="button"
              onClick={() => openSaveModal({ defaultCollectionId: activeCollection.id })}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs sm:text-sm font-medium rounded-xl bg-indigo-600 hover:bg-indigo-700 active:scale-[0.98] text-white shadow-[0_1px_2px_rgba(79,70,229,0.25)] transition-all duration-150 shrink-0 whitespace-nowrap"
            >
              <Plus className="w-4 h-4" />
              Save to {activeCollection.name}
            </button>
          </div>
        </div>

        <BookmarkCollectionView
          fixedCollectionId={activeCollection.id}
          hideCollectionFilter
          emptyTitle={`No items in ${activeCollection.name} yet`}
          emptyDescription="Save a bookmark or move existing bookmarks into this collection."
        />

        <ConfirmDialog
          open={Boolean(deletingTarget)}
          title={`Delete "${deletingTarget?.name}"?`}
          description="Choose what should happen to bookmarks currently inside this collection."
          confirmLabel="Delete collection"
          destructive
          onCancel={() => setDeletingTarget(null)}
          onConfirm={async () => {
            if (!deletingTarget) return;
            await deleteCollection(deletingTarget.id, deleteStrategy);
            showToast(`Deleted collection "${deletingTarget.name}".`, 'info');
            setDeletingTarget(null);
            navigate('/collections');
          }}
        >
          <div className="space-y-2 text-sm">
            <label className="flex items-start gap-2.5 p-3 rounded-lg border border-slate-200 dark:border-slate-700 cursor-pointer">
              <input
                type="radio"
                name="collection-delete-strategy"
                checked={deleteStrategy === 'move-to-unorganized'}
                onChange={() => setDeleteStrategy('move-to-unorganized')}
                className="mt-0.5 text-indigo-600"
              />
              <div>
                <div className="font-medium text-slate-900 dark:text-white">
                  Keep bookmarks (move to Unorganized)
                </div>
                <div className="text-xs text-slate-500 dark:text-slate-400">
                  Bookmarks stay safe in All Saved without a collection.
                </div>
              </div>
            </label>
            <label className="flex items-start gap-2.5 p-3 rounded-lg border border-slate-200 dark:border-slate-700 cursor-pointer">
              <input
                type="radio"
                name="collection-delete-strategy"
                checked={deleteStrategy === 'trash-bookmarks'}
                onChange={() => setDeleteStrategy('trash-bookmarks')}
                className="mt-0.5 text-red-600"
              />
              <div>
                <div className="font-medium text-slate-900 dark:text-white">
                  Move affected bookmarks to Trash
                </div>
                <div className="text-xs text-slate-500 dark:text-slate-400">
                  You can still restore them later from Trash.
                </div>
              </div>
            </label>
          </div>
        </ConfirmDialog>
      </div>
    );
  }

  if (id && id !== 'unorganized' && !activeCollection) {
    if (loading) {
      return <SkeletonGrid count={4} />;
    }
    return (
      <EmptyState
        icon={FolderOpen}
        title="Collection not found"
        description="This collection does not exist or may have been deleted."
        actionLabel="Back to all collections"
        onAction={() => navigate('/collections')}
      />
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-[26px] sm:text-[28px] font-bold text-slate-900 dark:text-white tracking-[-0.025em] leading-tight text-balance">
            Collections
          </h1>
          <p className="mt-1.5 text-sm text-slate-500 dark:text-slate-400 leading-relaxed">
            Organize links and images into focused personal libraries.
          </p>
        </div>

        <button
          type="button"
          onClick={() => openCollectionModal()}
          className="inline-flex items-center gap-1.5 px-4 py-2 text-xs sm:text-sm font-medium rounded-xl bg-indigo-600 hover:bg-indigo-700 active:scale-[0.98] dark:bg-indigo-500 dark:hover:bg-indigo-400 text-white shadow-[0_1px_2px_rgba(79,70,229,0.25)] transition-all duration-150 whitespace-nowrap shrink-0"
        >
          <Plus className="w-4 h-4" />
          New collection
        </button>
      </div>

      {collections.length === 0 ? (
        <EmptyState
          icon={FolderOpen}
          title="No collections yet"
          description="Create collections to group research, inspiration, reading lists, and work resources."
          actionLabel="Create collection"
          onAction={() => openCollectionModal()}
        />
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-5">
          {collections.map((col) => {
            const count = countByCollection.map.get(col.id) ?? 0;
            return (
              <div
                key={col.id}
                className="group rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700 shadow-[0_1px_2px_rgba(15,23,42,0.03)] hover:shadow-[0_10px_28px_-10px_rgba(15,23,42,0.1)] dark:hover:shadow-[0_10px_28px_-10px_rgba(0,0,0,0.45)] overflow-hidden flex flex-col transition-all duration-200"
              >
                <Link to={`/collections/${col.id}`} className="block aspect-16/9 bg-slate-50 dark:bg-slate-800 overflow-hidden border-b border-slate-100 dark:border-slate-800">
                  {col.coverImage && isSafeHttpUrl(col.coverImage) ? (
                    <img
                      src={col.coverImage}
                      alt={col.name}
                      loading="lazy"
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover group-hover:scale-[1.03] transition-transform duration-300"
                    />
                  ) : (
                    <div
                      className="w-full h-full flex items-center justify-center"
                      style={{
                        background: `linear-gradient(135deg, ${col.color}12 0%, ${col.color}28 100%)`,
                      }}
                    >
                      <FolderOpen className="w-8 h-8 stroke-[1.6]" style={{ color: col.color }} />
                    </div>
                  )}
                </Link>

                <div className="p-4.5 flex-1 flex flex-col justify-between gap-3">
                  <div>
                    <div className="flex items-center justify-between gap-2">
                      <Link
                        to={`/collections/${col.id}`}
                        className="font-display text-[15px] font-semibold tracking-tight text-slate-900 dark:text-white hover:text-indigo-600 dark:hover:text-indigo-400 truncate flex items-center gap-2 transition-colors"
                      >
                        <span
                          className="w-2.5 h-2.5 rounded-full shrink-0"
                          style={{ backgroundColor: col.color }}
                          aria-hidden="true"
                        />
                        <span className="truncate">{col.name}</span>
                      </Link>
                      <span className="text-xs font-mono tabular-nums text-slate-400 dark:text-slate-500 shrink-0">
                        {count}
                      </span>
                    </div>
                    {col.description && (
                      <p className="mt-1.5 text-xs text-slate-500 dark:text-slate-400 line-clamp-2 leading-relaxed">
                        {col.description}
                      </p>
                    )}
                  </div>

                  <div className="flex items-center justify-between pt-2.5 border-t border-slate-100 dark:border-slate-800 text-xs">
                    <Link
                      to={`/collections/${col.id}`}
                      className="font-medium text-indigo-600 dark:text-indigo-400 hover:text-indigo-700 dark:hover:text-indigo-300 transition-colors"
                    >
                      Open collection
                    </Link>
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => openCollectionModal(col)}
                        aria-label={`Edit ${col.name}`}
                        className="p-1.5 rounded-lg text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
                      >
                        <Edit3 className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setDeleteStrategy('move-to-unorganized');
                          setDeletingTarget(col);
                        }}
                        aria-label={`Delete ${col.name}`}
                        className="p-1.5 rounded-lg text-slate-400 hover:text-red-600 dark:hover:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/50 transition-colors"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            );
          })}

          <Link
            to="/collections/unorganized"
            className="rounded-2xl bg-white/70 dark:bg-slate-900/50 border border-dashed border-slate-300/90 dark:border-slate-700 hover:border-indigo-400 dark:hover:border-indigo-600 hover:bg-white dark:hover:bg-slate-900 p-6 flex flex-col justify-center items-center text-center gap-2 transition-all duration-150 min-h-[196px]"
          >
            <div className="w-10 h-10 rounded-xl bg-slate-100 dark:bg-slate-800 flex items-center justify-center mb-1">
              <FolderOpen className="w-5 h-5 text-slate-500 dark:text-slate-400" />
            </div>
            <div className="font-display text-sm font-semibold text-slate-800 dark:text-slate-200">
              Unorganized
            </div>
            <div className="text-xs font-mono text-slate-500 dark:text-slate-400 tabular-nums">
              {countByCollection.unorganized} saved items
            </div>
          </Link>
        </div>
      )}

      <ConfirmDialog
        open={Boolean(deletingTarget)}
        title={`Delete "${deletingTarget?.name}"?`}
        description="Choose what should happen to bookmarks currently inside this collection."
        confirmLabel="Delete collection"
        destructive
        onCancel={() => setDeletingTarget(null)}
        onConfirm={async () => {
          if (!deletingTarget) return;
          await deleteCollection(deletingTarget.id, deleteStrategy);
          showToast(`Deleted collection "${deletingTarget.name}".`, 'info');
          setDeletingTarget(null);
        }}
      >
        <div className="space-y-2 text-sm">
          <label className="flex items-start gap-2.5 p-3 rounded-lg border border-slate-200 dark:border-slate-700 cursor-pointer">
            <input
              type="radio"
              name="collection-delete-strategy-list"
              checked={deleteStrategy === 'move-to-unorganized'}
              onChange={() => setDeleteStrategy('move-to-unorganized')}
              className="mt-0.5 text-indigo-600"
            />
            <div>
              <div className="font-medium text-slate-900 dark:text-white">
                Keep bookmarks (move to Unorganized)
              </div>
              <div className="text-xs text-slate-500 dark:text-slate-400">
                Bookmarks stay safe in All Saved without a collection.
              </div>
            </div>
          </label>
          <label className="flex items-start gap-2.5 p-3 rounded-lg border border-slate-200 dark:border-slate-700 cursor-pointer">
            <input
              type="radio"
              name="collection-delete-strategy-list"
              checked={deleteStrategy === 'trash-bookmarks'}
              onChange={() => setDeleteStrategy('trash-bookmarks')}
              className="mt-0.5 text-red-600"
            />
            <div>
              <div className="font-medium text-slate-900 dark:text-white">
                Move affected bookmarks to Trash
              </div>
              <div className="text-xs text-slate-500 dark:text-slate-400">
                You can still restore them later from Trash.
              </div>
            </div>
          </label>
        </div>
      </ConfirmDialog>
    </div>
  );
}
