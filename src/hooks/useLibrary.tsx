import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { db } from '../database/db';
import { DEFAULT_SETTINGS, initializeDatabase } from '../database/migrations';
import * as bookmarkService from '../services/bookmarkService';
import * as imageService from '../services/imageService';
import { AppSettings, Bookmark, Collection, TagRecord } from '../types';

interface LibraryContextValue {
  bookmarks: Bookmark[];
  activeBookmarks: Bookmark[];
  trashedBookmarks: Bookmark[];
  collections: Collection[];
  tags: TagRecord[];
  settings: AppSettings;
  loading: boolean;
  error: string | null;
  refresh: () => Promise<void>;
  createBookmark: typeof bookmarkService.createBookmark;
  updateBookmark: typeof bookmarkService.updateBookmark;
  toggleFavorite: typeof bookmarkService.toggleFavorite;
  moveBookmarkToCollection: typeof bookmarkService.moveBookmarkToCollection;
  softDeleteBookmark: typeof bookmarkService.softDeleteBookmark;
  restoreBookmark: typeof bookmarkService.restoreBookmark;
  permanentlyDeleteBookmark: typeof bookmarkService.permanentlyDeleteBookmark;
  emptyTrash: typeof bookmarkService.emptyTrash;
  createCollection: typeof bookmarkService.createCollection;
  updateCollection: typeof bookmarkService.updateCollection;
  deleteCollection: typeof bookmarkService.deleteCollection;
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
        db.collections.orderBy('name').toArray(),
        db.tags.orderBy('name').toArray(),
        db.settings.get('app-settings'),
      ]);
      setBookmarks(allBookmarks);
      setCollections(allCollections);
      setTags(allTags);
      if (savedSettings) {
        settingsRef.current = savedSettings;
        setSettings(savedSettings);
      }
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to access local browser database.');
    }
  }, []);

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        await initializeDatabase();
        if (active) {
          await loadAll();
        }
      } catch (err) {
        if (active) {
          setError(
            err instanceof Error ? err.message : 'Unable to initialize local storage database.'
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
    async (input: Parameters<typeof bookmarkService.createCollection>[0]) => {
      const created = await bookmarkService.createCollection(input);
      await loadAll();
      return created;
    },
    [loadAll]
  );

  const updateCollection = useCallback(
    async (id: string, patch: Parameters<typeof bookmarkService.updateCollection>[1]) => {
      const updated = await bookmarkService.updateCollection(id, patch);
      await loadAll();
      return updated;
    },
    [loadAll]
  );

  const deleteCollection = useCallback(
    async (id: string, strategy: 'move-to-unorganized' | 'trash-bookmarks') => {
      await bookmarkService.deleteCollection(id, strategy);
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
        loading,
        error,
        refresh: loadAll,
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
