import Dexie, { Table } from 'dexie';
import {
  AppSettings,
  AssetRecord,
  Bookmark,
  BookmarkTag,
  Collection,
  ImageRecord,
  SyncQueueItem,
  TagRecord,
} from '../types';

export class SavealinkDatabase extends Dexie {
  bookmarks!: Table<Bookmark, string>;
  collections!: Table<Collection, string>;
  tags!: Table<TagRecord, string>;
  bookmarkTags!: Table<BookmarkTag, string>;
  images!: Table<ImageRecord, string>;
  settings!: Table<AppSettings, string>;
  assets!: Table<AssetRecord, string>;
  syncQueue!: Table<SyncQueueItem, string>;

  constructor() {
    super('savealink_db');

    this.version(1).stores({
      bookmarks:
        'id, url, normalizedUrl, title, collectionId, kind, category, isFavorite, createdAt, updatedAt, deletedAt, *tags',
      collections: 'id, name, createdAt, updatedAt',
      tags: 'id, &name, createdAt',
      bookmarkTags: 'id, bookmarkId, tagId, [bookmarkId+tagId]',
      images: 'id, bookmarkId, createdAt',
      settings: 'id',
    });

    // Additive v2 schema for cloud asset metadata cache and offline mutation queue
    this.version(2).stores({
      bookmarks:
        'id, url, normalizedUrl, title, collectionId, kind, category, isFavorite, createdAt, updatedAt, deletedAt, *tags',
      collections: 'id, name, sortOrder, createdAt, updatedAt',
      tags: 'id, &name, createdAt',
      bookmarkTags: 'id, bookmarkId, tagId, [bookmarkId+tagId]',
      images: 'id, bookmarkId, createdAt',
      settings: 'id',
      assets: 'id, bookmarkId, collectionId, assetType, createdAt',
      syncQueue: 'id, entityType, entityId, operation, status, createdAt',
    });
  }
}

export const db = new SavealinkDatabase();
