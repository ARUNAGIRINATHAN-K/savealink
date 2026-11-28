import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { db } from '../database/db';
import { DEFAULT_SETTINGS, initializeDatabase } from '../database/migrations';
import * as bookmarkService from '../services/bookmarkService';
import * as collectionService from '../services/collectionService';
import * as imageService from '../services/imageService';
import {
  enqueueSyncMutation,
  isOnline,
  pullCloudToCache,
  syncWorkspaceSettingsToCloud,
} from '../services/syncService';
import { AppSettings, Bookmark, Collection, SyncStatusSnapshot, TagRecord } from '../types';
import { getSupabaseClient } from '../utils/supabase';
import { useSyncStatus } from './useSyncStatus';

interface LibraryContextValue {
  bookmarks: Bookmark[];
  activeBookmarks: Bookmark[];
  trashedBookmarks: Bookmark[];
  collections: Collection[];
  tags: TagRecord[];
  settings: AppSettings;
  syncStatus: SyncStatusSnapshot;
  loading: boolean;
  error: string | null;
  refresh: () => Promise<void>;
  syncNow: () => Promise<boolean>;
  createBookmark: typeof bookmarkService.createBookmark;
  updateBookmark: typeof bookmarkService.updateBookmark;
  toggleFavorite: typeof bookmarkService.toggleFavorite;
  moveBookmarkToCollection: typeof bookmarkService.moveBookmarkToCollection;
  softDeleteBookmark: typeof bookmarkService.softDeleteBookmark;
  restoreBookmark: typeof bookmarkService.restoreBookmark;
  permanentlyDeleteBookmark: typeof bookmarkService.permanentlyDeleteBookmark;
  emptyTrash: typeof bookmarkService.emptyTrash;
  createCollection: typeof collectionService.createCollection;
  updateCollection: typeof collectionService.updateCollection;
  reorderCollections: typeof collectionService.reorderCollections;
  deleteCollection: typeof collectionService.deleteCollection;
  uploadImage: typeof imageService.uploadImageToLibrary;
  updateSettings: (patch: Partial<AppSettings>) => Promise<void>;
  recordRecentSearch: (query: string) => Promise<void>;
}

const LibraryContext = createContext<LibraryContextValue | null>(null);

export function LibraryProvider({ children }: { children: React.ReactNode }) {
  const [bookmarks, setBookmarks] = useState<Bookmark[]>([]);
  const [collections, setCollections] = useState<Collection[]>([]);
  const [tags, setTags] = useState<TagRecord[]>([]);
  const [settings, setSettings] = useState<AppSettings>(DEFAULT_SETTINGS);
  const settingsRef = useRef<AppSettings>(DEFAULT_SETTINGS);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadAll = useCallback(async () => {
    try {
      const [allBookmarks, allCollections, allTags, savedSettings] = await Promise.all([
        db.bookmarks.toArray(),
        db.collections.toArray(),
        db.tags.orderBy('name').toArray(),
        db.settings.get('app-settings'),
      ]);

      allCollections.sort((a, b) => {
        const orderDiff = (a.sortOrder ?? 0) - (b.sortOrder ?? 0);
        if (orderDiff !== 0) return orderDiff;
        return a.name.localeCompare(b.name);
      });

      setBookmarks(allBookmarks);
      setCollections(allCollections);
      setTags(allTags);
      if (savedSettings) {
        settingsRef.current = savedSettings;
        setSettings(savedSettings);
      }
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to access library database.');
    }
  }, []);

  const { status: syncStatus, syncNow } = useSyncStatus(loadAll);

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        await initializeDatabase();
        if (getSupabaseClient() && isOnline()) {
          await pullCloudToCache();
        }
        if (active) {
          await loadAll();
        }
      } catch (err) {
        if (active) {
          setError(
            err instanceof Error ? err.message : 'Unable to initialize library database.'
          );
        }
      } finally {
        if (active) {
          setLoading(false);
        }
      }
    })();
    return () => {
      active = false;
    };
  }, [loadAll]);

  const createBookmark = useCallback(
    async (input: Parameters<typeof bookmarkService.createBookmark>[0]) => {
      const created = await bookmarkService.createBookmark(input);
      await loadAll();
      return created;
    },
    [loadAll]
  );

  const updateBookmark = useCallback(
    async (id: string, patch: Parameters<typeof bookmarkService.updateBookmark>[1]) => {
      const updated = await bookmarkService.updateBookmark(id, patch);
      await loadAll();
      return updated;
    },
    [loadAll]
  );

  const toggleFavorite = useCallback(
    async (id: string) => {
      const updated = await bookmarkService.toggleFavorite(id);
      await loadAll();
      return updated;
    },
    [loadAll]
  );

  const moveBookmarkToCollection = useCallback(
    async (id: string, collectionId: string | null) => {
      const updated = await bookmarkService.moveBookmarkToCollection(id, collectionId);
      await loadAll();
      return updated;
    },
    [loadAll]
  );

  const softDeleteBookmark = useCallback(
    async (id: string) => {
      await bookmarkService.softDeleteBookmark(id);
      await loadAll();
    },
    [loadAll]
  );

  const restoreBookmark = useCallback(
    async (id: string) => {
      await bookmarkService.restoreBookmark(id);
      await loadAll();
    },
    [loadAll]
  );

  const permanentlyDeleteBookmark = useCallback(
    async (id: string) => {
      await bookmarkService.permanentlyDeleteBookmark(id);
      await loadAll();
    },
    [loadAll]
  );

  const emptyTrash = useCallback(async () => {
    const count = await bookmarkService.emptyTrash();
    await loadAll();
    return count;
  }, [loadAll]);

  const createCollection = useCallback(
    async (input: Parameters<typeof collectionService.createCollection>[0]) => {
      const created = await collectionService.createCollection(input);
      await loadAll();
      return created;
    },
    [loadAll]
  );

  const updateCollection = useCallback(
    async (id: string, patch: Parameters<typeof collectionService.updateCollection>[1]) => {
      const updated = await collectionService.updateCollection(id, patch);
      await loadAll();
      return updated;
    },
    [loadAll]
  );

  const reorderCollections = useCallback(
    async (orderedIds: string[]) => {
      const updated = await collectionService.reorderCollections(orderedIds);
      await loadAll();
      return updated;
    },
    [loadAll]
  );

  const deleteCollection = useCallback(
    async (id: string, strategy: 'move-to-unorganized' | 'trash-bookmarks') => {
      await collectionService.deleteCollection(id, strategy);
      await loadAll();
    },
    [loadAll]
  );

  const uploadImage = useCallback(
    async (params: Parameters<typeof imageService.uploadImageToLibrary>[0]) => {
      const result = await imageService.uploadImageToLibrary(params);
      await loadAll();
      return result;
    },
    [loadAll]
  );

  const updateSettings = useCallback(async (patch: Partial<AppSettings>) => {
    const nextSettings: AppSettings = {
      ...settingsRef.current,
      ...patch,
      id: 'app-settings',
      updatedAt: Date.now(),
    };
    settingsRef.current = nextSettings;
    setSettings(nextSettings);
    await db.settings.put(nextSettings);

    const sb = getSupabaseClient();
    if (sb && isOnline()) {
      try {
        await syncWorkspaceSettingsToCloud(nextSettings, sb);
      } catch {
        await enqueueSyncMutation({
          entityType: 'settings',
          entityId: 'app-settings',
          operation: 'upsert',
          payload: nextSettings,
        });
      }
    } else if (sb) {
      await enqueueSyncMutation({
        entityType: 'settings',
        entityId: 'app-settings',
        operation: 'upsert',
        payload: nextSettings,
      });
    }
  }, []);

  const recordRecentSearch = useCallback(
    async (query: string) => {
      const trimmed = query.trim();
      if (!trimmed) return;
      const next = [
        trimmed,
        ...settingsRef.current.recentSearches.filter((q) => q !== trimmed),
      ].slice(0, 6);
      await updateSettings({ recentSearches: next });
    },
    [updateSettings]
  );

  const activeBookmarks = bookmarks.filter((b) => b.deletedAt === null);
  const trashedBookmarks = bookmarks.filter((b) => b.deletedAt !== null);

  return (
    <LibraryContext.Provider
      value={{
        bookmarks,
        activeBookmarks,
        trashedBookmarks,
        collections,
        tags,
        settings,
        syncStatus,
        loading,
        error,
        refresh: loadAll,
        syncNow,
        createBookmark,
        updateBookmark,
        toggleFavorite,
        moveBookmarkToCollection,
        softDeleteBookmark,
        restoreBookmark,
        permanentlyDeleteBookmark,
        emptyTrash,
        createCollection,
        updateCollection,
        reorderCollections,
        deleteCollection,
        uploadImage,
        updateSettings,
        recordRecentSearch,
      }}
    >
      {children}
    </LibraryContext.Provider>
  );
}

export function useLibrary(): LibraryContextValue {
  const ctx = useContext(LibraryContext);
  if (!ctx) throw new Error('useLibrary must be used within LibraryProvider');
  return ctx;
}
