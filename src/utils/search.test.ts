import test from 'node:test';
import assert from 'node:assert/strict';
import {
  filterAndSortBookmarks,
  splitHighlightSegments,
  groupBookmarksByDate,
} from './search';
import { Bookmark, Collection } from '../types';

const now = new Date('2026-11-27T12:00:00Z').getTime();

const collections: Collection[] = [
  {
    id: 'col_tech',
    name: 'Technology',
    description: '',
    coverImage: '',
    color: '#4F46E5',
    createdAt: now,
    updatedAt: now,
  },
];

const bookmarks: Bookmark[] = [
  {
    id: 'b1',
    title: 'React Documentation',
    url: 'https://react.dev',
    normalizedUrl: 'https://react.dev',
    domain: 'react.dev',
    description: 'The library for web and native user interfaces',
    thumbnailUrl: '',
    faviconUrl: '',
    category: 'learning',
    kind: 'link',
    collectionId: 'col_tech',
    tags: ['react', 'frontend'],
    notes: 'Read hooks guide',
    isFavorite: true,
    createdAt: now - 1000 * 60 * 30,
    updatedAt: now - 1000 * 60 * 10,
    deletedAt: null,
  },
  {
    id: 'b2',
    title: 'Alpine Coastal Photo',
    url: 'https://example.com/coast.jpg',
    normalizedUrl: 'https://example.com/coast.jpg',
    domain: 'example.com',
    description: 'Scenic travel reference',
    thumbnailUrl: '',
    faviconUrl: '',
    category: 'image',
    kind: 'image',
    collectionId: null,
    tags: ['travel'],
    notes: '',
    isFavorite: false,
    createdAt: now - 1000 * 60 * 60 * 30,
    updatedAt: now - 1000 * 60 * 60 * 30,
    deletedAt: null,
  },
  {
    id: 'b3',
    title: 'Deleted Link',
    url: 'https://old.example.com',
    normalizedUrl: 'https://old.example.com',
    domain: 'old.example.com',
    description: '',
    thumbnailUrl: '',
    faviconUrl: '',
    category: 'website',
    kind: 'link',
    collectionId: null,
    tags: [],
    notes: '',
    isFavorite: false,
    createdAt: now - 1000 * 60 * 60 * 24 * 10,
    updatedAt: now,
    deletedAt: now,
  },
];

test('filterAndSortBookmarks excludes trashed items by default and filters by query/collection/kind', () => {
  const all = filterAndSortBookmarks(bookmarks, collections, {
    query: '',
    sortBy: 'newest',
  });
  assert.equal(all.length, 2);

  const byColName = filterAndSortBookmarks(bookmarks, collections, {
    query: 'technology',
    sortBy: 'newest',
  });
  assert.equal(byColName.length, 1);
  assert.equal(byColName[0].id, 'b1');

  const trashOnly = filterAndSortBookmarks(bookmarks, collections, {
    query: '',
    onlyDeleted: true,
    sortBy: 'newest',
  });
  assert.equal(trashOnly.length, 1);
  assert.equal(trashOnly[0].id, 'b3');
});

test('filterAndSortBookmarks sorts alphabetically A-Z and Z-A', () => {
  const asc = filterAndSortBookmarks(bookmarks, collections, {
    query: '',
    sortBy: 'alpha-asc',
  });
  assert.deepEqual(asc.map((b) => b.id), ['b2', 'b1']);

  const desc = filterAndSortBookmarks(bookmarks, collections, {
    query: '',
    sortBy: 'alpha-desc',
  });
  assert.deepEqual(desc.map((b) => b.id), ['b1', 'b2']);
});

test('splitHighlightSegments marks matching query substrings case-insensitively', () => {
  const segs = splitHighlightSegments('React Documentation Guide', 'doc');
  assert.equal(segs.some((s) => s.highlighted && s.text === 'Doc'), true);
});

test('groupBookmarksByDate groups items into Today, Yesterday, Earlier', () => {
  const grouped = groupBookmarksByDate([bookmarks[0], bookmarks[1], bookmarks[2]], now);
  assert.equal(grouped[0].label, 'Today');
  assert.equal(grouped[1].label, 'Yesterday');
  assert.equal(grouped[2].label, 'Earlier');
});
