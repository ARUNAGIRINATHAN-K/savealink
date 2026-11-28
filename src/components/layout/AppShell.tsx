import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { useLibrary } from '../../hooks/useLibrary';
import { useThemeSync } from '../../hooks/useTheme';
import { useToast } from '../../hooks/useToast';
import { downloadUploadedImage } from '../../services/imageService';
import { Bookmark, Collection, ContentCategory } from '../../types';
import { ConfirmDialog } from '../common/ConfirmDialog';
import { ToastContainer } from '../common/ToastContainer';
import { BookmarkDetailModal } from '../modals/BookmarkDetailModal';
import { CollectionModal } from '../modals/CollectionModal';
import { SaveBookmarkModal } from '../modals/SaveBookmarkModal';
import { GlobalSearchModal } from '../search/GlobalSearchModal';
import { Sidebar } from './Sidebar';
import { TopBar } from './TopBar';

interface AppActionsContextValue {
  searchQuery: string;
  setSearchQuery: (q: string) => void;
  openSaveModal: (opts?: {
    mode?: 'link' | 'upload';
    defaultCollectionId?: string | null;
    defaultCategory?: ContentCategory;
  }) => void;
  openEditModal: (bookmark: Bookmark) => void;
  openDetailModal: (bookmark: Bookmark) => void;
  openCollectionModal: (collection?: Collection | null) => void;
  openGlobalSearch: () => void;
  requestDeleteBookmark: (bookmark: Bookmark) => void;
  requestPermanentDelete: (bookmark: Bookmark) => void;
  handleCopyLink: (bookmark: Bookmark) => void;
  handleDownloadImage: (bookmark: Bookmark) => void;
  handleToggleFavorite: (bookmark: Bookmark) => void;
  handleMoveToCollection: (bookmark: Bookmark, collectionId: string | null) => void;
  handleRestoreBookmark: (bookmark: Bookmark) => void;
}

const AppActionsContext = createContext<AppActionsContextValue | null>(null);

export function useAppActions(): AppActionsContextValue {
  const ctx = useContext(AppActionsContext);
  if (!ctx) throw new Error('useAppActions must be used inside AppShell');
  return ctx;
}

export function AppShell({ children }: { children: React.ReactNode }) {
  const {
    collections,
    settings,
    updateSettings,
    toggleFavorite,
    moveBookmarkToCollection,
    softDeleteBookmark,
    restoreBookmark,
    permanentlyDeleteBookmark,
  } = useLibrary();
  const { showToast } = useToast();

  useThemeSync();

  const [searchQuery, setSearchQuery] = useState('');
  const [mobileNavOpen, setMobileNavOpen] = useState(false);

  const [saveModalOpen, setSaveModalOpen] = useState(false);
  const [saveInitialMode, setSaveInitialMode] = useState<'link' | 'upload'>('link');
  const [saveDefaultCollectionId, setSaveDefaultCollectionId] = useState<string | null>(null);
  const [saveDefaultCategory, setSaveDefaultCategory] = useState<ContentCategory | undefined>(
    undefined
  );
  const [editingBookmark, setEditingBookmark] = useState<Bookmark | null>(null);

  const [detailBookmark, setDetailBookmark] = useState<Bookmark | null>(null);

  const [collectionModalOpen, setCollectionModalOpen] = useState(false);
  const [editingCollection, setEditingCollection] = useState<Collection | null>(null);

  const [globalSearchOpen, setGlobalSearchOpen] = useState(false);

  const [confirmPermanentTarget, setConfirmPermanentTarget] = useState<Bookmark | null>(null);

  const openSaveModal = useCallback(
    (opts?: {
      mode?: 'link' | 'upload';
      defaultCollectionId?: string | null;
      defaultCategory?: ContentCategory;
    }) => {
      setEditingBookmark(null);
      setSaveInitialMode(opts?.mode ?? 'link');
      setSaveDefaultCollectionId(opts?.defaultCollectionId ?? null);
      setSaveDefaultCategory(opts?.defaultCategory);
      setSaveModalOpen(true);
    },
    []
  );

  const openEditModal = useCallback((bookmark: Bookmark) => {
    setEditingBookmark(bookmark);
    setSaveInitialMode('link');
    setSaveDefaultCategory(undefined);
    setSaveModalOpen(true);
  }, []);

  const openDetailModal = useCallback((bookmark: Bookmark) => {
    setDetailBookmark(bookmark);
  }, []);

  const openCollectionModal = useCallback((collection?: Collection | null) => {
    setEditingCollection(collection ?? null);
    setCollectionModalOpen(true);
  }, []);

  const openGlobalSearch = useCallback(() => {
    setGlobalSearchOpen(true);
  }, []);

  // Global keyboard shortcuts: Ctrl/Cmd+K and Ctrl/Cmd+N
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const mod = e.metaKey || e.ctrlKey;
      if (!mod) return;
      const key = e.key.toLowerCase();
      if (key === 'k') {
        e.preventDefault();
        setGlobalSearchOpen(true);
      } else if (key === 'n') {
        const tag = (e.target as HTMLElement)?.tagName;
        if (tag !== 'INPUT' && tag !== 'TEXTAREA') {
          e.preventDefault();
          openSaveModal();
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [openSaveModal]);

  const handleCopyLink = useCallback(
    async (bookmark: Bookmark) => {
      try {
        await navigator.clipboard.writeText(bookmark.url);
        showToast('Link copied to clipboard.', 'success');
      } catch {
        showToast('Clipboard access unavailable in this browser context.', 'warning');
      }
    },
    [showToast]
  );

  const handleDownloadImage = useCallback(
    async (bookmark: Bookmark) => {
      if (!bookmark.imageId) {
        showToast('Original image file is not stored in cloud storage.', 'warning');
        return;
      }
      const downloaded = await downloadUploadedImage(bookmark.imageId, bookmark.title);
      if (downloaded) {
        showToast('Image download started.', 'success');
      } else {
        showToast('Could not locate uploaded image data in cloud storage.', 'error');
      }
    },
    [showToast]
  );

  const handleToggleFavorite = useCallback(
    async (bookmark: Bookmark) => {
      const updated = await toggleFavorite(bookmark.id);
      if (detailBookmark?.id === bookmark.id) {
        setDetailBookmark(updated);
      }
      showToast(
        updated.isFavorite ? 'Added to favorites.' : 'Removed from favorites.',
        'info'
      );
    },
    [toggleFavorite, detailBookmark, showToast]
  );

  const handleMoveToCollection = useCallback(
    async (bookmark: Bookmark, collectionId: string | null) => {
      await moveBookmarkToCollection(bookmark.id, collectionId);
      if (detailBookmark?.id === bookmark.id) {
        setDetailBookmark((prev) => (prev ? { ...prev, collectionId } : prev));
      }
      const colName = collectionId
        ? collections.find((c) => c.id === collectionId)?.name ?? 'collection'
        : 'Unorganized';
      showToast(`Moved to ${colName}.`, 'success');
    },
    [moveBookmarkToCollection, detailBookmark, collections, showToast]
  );

  const requestDeleteBookmark = useCallback(
    async (bookmark: Bookmark) => {
      await softDeleteBookmark(bookmark.id);
      if (detailBookmark?.id === bookmark.id) {
        setDetailBookmark(null);
      }
      showToast(`Moved "${bookmark.title}" to Trash.`, 'info');
    },
    [softDeleteBookmark, detailBookmark, showToast]
  );

  const handleRestoreBookmark = useCallback(
    async (bookmark: Bookmark) => {
      await restoreBookmark(bookmark.id);
      showToast(`Restored "${bookmark.title}".`, 'success');
    },
    [restoreBookmark, showToast]
  );

  const requestPermanentDelete = useCallback((bookmark: Bookmark) => {
    setConfirmPermanentTarget(bookmark);
  }, []);

  const detailCollection = detailBookmark?.collectionId
    ? collections.find((c) => c.id === detailBookmark.collectionId)
    : undefined;

  return (
    <AppActionsContext.Provider
      value={{
        searchQuery,
        setSearchQuery,
        openSaveModal,
        openEditModal,
        openDetailModal,
        openCollectionModal,
        openGlobalSearch,
        requestDeleteBookmark,
        requestPermanentDelete,
        handleCopyLink,
        handleDownloadImage,
        handleToggleFavorite,
        handleMoveToCollection,
        handleRestoreBookmark,
      }}
    >
      <div className="min-h-screen flex bg-[#FAFAFA] dark:bg-slate-950 text-slate-900 dark:text-slate-100">
        <Sidebar
          collapsed={settings.sidebarCollapsed}
          onToggleCollapse={() =>
            void updateSettings({ sidebarCollapsed: !settings.sidebarCollapsed })
          }
          mobileOpen={mobileNavOpen}
          onCloseMobile={() => setMobileNavOpen(false)}
          onOpenSaveModal={() => openSaveModal()}
        />

        <div className="flex-1 flex flex-col min-w-0">
          <TopBar
            searchQuery={searchQuery}
            onSearchQueryChange={setSearchQuery}
            onOpenGlobalSearch={() => setGlobalSearchOpen(true)}
            onOpenSaveModal={() => openSaveModal()}
            onOpenMobileNav={() => setMobileNavOpen(true)}
          />

          <main className="flex-1 w-full max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-10 py-7 sm:py-8">
            {children}
          </main>
        </div>
      </div>

      <SaveBookmarkModal
        open={saveModalOpen}
        editingBookmark={editingBookmark}
        initialMode={saveInitialMode}
        defaultCollectionId={saveDefaultCollectionId}
        defaultCategory={saveDefaultCategory}
        onClose={() => {
          setSaveModalOpen(false);
          setEditingBookmark(null);
          setSaveDefaultCategory(undefined);
        }}
      />

      <BookmarkDetailModal
        bookmark={detailBookmark}
        collection={detailCollection}
        onClose={() => setDetailBookmark(null)}
        onEdit={openEditModal}
        onToggleFavorite={handleToggleFavorite}
        onCopyLink={handleCopyLink}
        onDownloadImage={handleDownloadImage}
        onDelete={requestDeleteBookmark}
      />

      <CollectionModal
        open={collectionModalOpen}
        editingCollection={editingCollection}
        onClose={() => {
          setCollectionModalOpen(false);
          setEditingCollection(null);
        }}
      />

      <GlobalSearchModal
        open={globalSearchOpen}
        onClose={() => setGlobalSearchOpen(false)}
        onSelectBookmark={(bm) => setDetailBookmark(bm)}
      />

      <ConfirmDialog
        open={Boolean(confirmPermanentTarget)}
        title="Permanently delete item?"
        description={
          confirmPermanentTarget
            ? `"${confirmPermanentTarget.title}" will be permanently removed from your local library and cannot be recovered.`
            : ''
        }
        confirmLabel="Delete permanently"
        destructive
        onCancel={() => setConfirmPermanentTarget(null)}
        onConfirm={() => {
          if (confirmPermanentTarget) {
            void permanentlyDeleteBookmark(confirmPermanentTarget.id);
            showToast('Permanently deleted.', 'info');
            setConfirmPermanentTarget(null);
          }
        }}
      />

      <ToastContainer />
    </AppActionsContext.Provider>
  );
}
