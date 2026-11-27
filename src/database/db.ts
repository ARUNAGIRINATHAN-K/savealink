import Dexie, { Table } from 'dexie';
import {
  AppSettings,
  Bookmark,
  BookmarkTag,
  Collection,
  ImageRecord,
  TagRecord,
} from '../types';

export class SavealinkDatabase extends Dexie {
  bookmarks!: Table<Bookmark, string>;
  collections!: Table<Collection, string>;
  tags!: Table<TagRecord, string>;
  bookmarkTags!: Table<BookmarkTag, string>;
  images!: Table<ImageRecord, string>;
  settings!: Table<AppSettings, string>;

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
  }
}

export const db = new SavealinkDatabase();
