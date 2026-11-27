import React, { useMemo, useState } from 'react';
import { Trash2 } from 'lucide-react';
import { BookmarkCard } from '../components/bookmarks/BookmarkCard';
import { ConfirmDialog } from '../components/common/ConfirmDialog';
import { EmptyState } from '../components/common/EmptyState';
import { useAppActions } from '../components/layout/AppShell';
import { useLibrary } from '../hooks/useLibrary';
import { useToast } from '../hooks/useToast';
import { filterAndSortBookmarks } from '../utils/search';

export function Trash() {
  const { trashedBookmarks, collections, settings, emptyTrash } = useLibrary();
  const {
    searchQuery,
    openDetailModal,
    openEditModal,
    handleToggleFavorite,
    handleMoveToCollection,
    handleCopyLink,
    requestDeleteBookmark,
    handleRestoreBookmark,
    requestPermanentDelete,
  } = useAppActions();
  const { showToast } = useToast();

  const [confirmEmptyOpen, setConfirmEmptyOpen] = useState(false);

  const items = useMemo(() => {
    return filterAndSortBookmarks(trashedBookmarks, collections, {
      query: searchQuery,
      onlyDeleted: true,
      sortBy: 'updated',
    });
  }, [trashedBookmarks, collections, searchQuery]);

  const collectionMap = useMemo(
    () => new Map(collections.map((c) => [c.id, c])),
    [collections]
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-[26px] sm:text-[28px] font-bold text-slate-900 dark:text-white tracking-[-0.025em] leading-tight text-balance">
            Trash
          </h1>
          <p className="mt-1.5 text-sm text-slate-500 dark:text-slate-400 leading-relaxed">
            Deleted items stay here until you restore them or permanently erase them.
          </p>
        </div>

        {trashedBookmarks.length > 0 && (
          <button
            type="button"
            onClick={() => setConfirmEmptyOpen(true)}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs sm:text-sm font-medium rounded-xl border border-red-200 dark:border-red-900 bg-red-50/90 dark:bg-red-950/50 text-red-700 dark:text-red-300 hover:bg-red-100 dark:hover:bg-red-900/60 transition-colors whitespace-nowrap shrink-0"
          >
            <Trash2 className="w-4 h-4" />
            Empty Trash ({trashedBookmarks.length})
          </button>
        )}
      </div>

      {items.length === 0 ? (
        <EmptyState
          icon={Trash2}
          title="Trash is empty"
          description="Items you delete from your library will appear here so you can restore them anytime."
        />
      ) : (
        <div className="space-y-2.5" data-testid="trash-list">
          {items.map((bm) => (
            <BookmarkCard
              key={bm.id}
              bookmark={bm}
              collection={bm.collectionId ? collectionMap.get(bm.collectionId) : undefined}
              collections={collections}
              viewMode="list"
              density={settings.cardDensity}
              searchQuery={searchQuery}
              isTrashView
              onOpenDetail={openDetailModal}
              onEdit={openEditModal}
              onToggleFavorite={handleToggleFavorite}
              onMoveToCollection={handleMoveToCollection}
              onCopyLink={handleCopyLink}
              onDelete={requestDeleteBookmark}
              onRestore={handleRestoreBookmark}
              onPermanentDelete={requestPermanentDelete}
            />
          ))}
        </div>
      )}

      <ConfirmDialog
        open={confirmEmptyOpen}
        title="Empty Trash permanently?"
        description={`All ${trashedBookmarks.length} items in Trash (including any uploaded images inside them) will be permanently deleted and cannot be recovered.`}
        confirmLabel="Empty Trash"
        destructive
        onCancel={() => setConfirmEmptyOpen(false)}
        onConfirm={async () => {
          const count = await emptyTrash();
          setConfirmEmptyOpen(false);
          showToast(`Permanently deleted ${count} items from Trash.`, 'info');
        }}
      />
    </div>
  );
}
