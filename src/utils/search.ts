import { Bookmark, Collection, FilterCriteria, SortOption } from '../types';

export interface HighlightSegment {
  text: string;
  highlighted: boolean;
}

export function filterAndSortBookmarks(
  bookmarks: Bookmark[],
  collections: Collection[],
  criteria: FilterCriteria
): Bookmark[] {
  const collectionMap = new Map<string, string>();
  for (const col of collections) {
    collectionMap.set(col.id, col.name.toLowerCase());
  }

  const q = criteria.query.trim().toLowerCase();
  const now = Date.now();
  const recentCutoff = criteria.recentDays
    ? now - criteria.recentDays * 24 * 60 * 60 * 1000
    : null;

  const filtered = bookmarks.filter((item) => {
    // Deleted state filter
    if (criteria.onlyDeleted) {
      if (item.deletedAt === null) return false;
    } else if (!criteria.includeDeleted) {
      if (item.deletedAt !== null) return false;
    }

    if (criteria.kind && criteria.kind !== 'all' && item.kind !== criteria.kind) {
      return false;
    }

    if (criteria.favoritesOnly && !item.isFavorite) {
      return false;
    }

    if (criteria.collectionId && criteria.collectionId !== 'all') {
      if (criteria.collectionId === 'unorganized') {
        if (item.collectionId !== null) return false;
      } else if (item.collectionId !== criteria.collectionId) {
        return false;
      }
    }

    if (criteria.tag && criteria.tag !== 'all') {
      const targetTag = criteria.tag.toLowerCase();
      if (!item.tags.some((t) => t.toLowerCase() === targetTag)) {
        return false;
      }
    }

    if (criteria.category && criteria.category !== 'all') {
      if (item.category !== criteria.category) return false;
    }

    if (recentCutoff !== null && item.createdAt < recentCutoff) {
      return false;
    }

    if (q) {
      const colName = item.collectionId ? (collectionMap.get(item.collectionId) ?? '') : '';
      const haystack = [
        item.title,
        item.url,
        item.domain,
        item.description,
        item.notes,
        item.tags.join(' '),
        colName,
      ]
        .join(' ')
        .toLowerCase();
      if (!haystack.includes(q)) return false;
    }

    return true;
  });

  return sortBookmarks(filtered, criteria.sortBy);
}

export function sortBookmarks(items: Bookmark[], sortBy: SortOption): Bookmark[] {
  const copy = [...items];
  switch (sortBy) {
    case 'newest':
      return copy.sort((a, b) => b.createdAt - a.createdAt);
    case 'oldest':
      return copy.sort((a, b) => a.createdAt - b.createdAt);
    case 'alpha-asc':
      return copy.sort((a, b) => a.title.localeCompare(b.title, undefined, { sensitivity: 'base' }));
    case 'alpha-desc':
      return copy.sort((a, b) => b.title.localeCompare(a.title, undefined, { sensitivity: 'base' }));
    case 'updated':
      return copy.sort((a, b) => b.updatedAt - a.updatedAt);
    default:
      return copy;
  }
}

export function splitHighlightSegments(text: string, query: string): HighlightSegment[] {
  const trimmed = query.trim();
  if (!trimmed || !text) {
    return [{ text, highlighted: false }];
  }

  const escaped = trimmed.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const regex = new RegExp(`(${escaped})`, 'gi');
  const parts = text.split(regex);
  const lowerQuery = trimmed.toLowerCase();

  return parts
    .filter((part) => part.length > 0)
    .map((part) => ({
      text: part,
      highlighted: part.toLowerCase() === lowerQuery,
    }));
}

export type DateGroupLabel = 'Today' | 'Yesterday' | 'This week' | 'Earlier';

export interface DateGroupedBookmarks {
  label: DateGroupLabel;
  items: Bookmark[];
}

export function groupBookmarksByDate(
  items: Bookmark[],
  referenceNow = Date.now()
): DateGroupedBookmarks[] {
  const startOfToday = new Date(referenceNow);
  startOfToday.setHours(0, 0, 0, 0);
  const todayMs = startOfToday.getTime();
  const yesterdayMs = todayMs - 24 * 60 * 60 * 1000;
  const weekMs = todayMs - 7 * 24 * 60 * 60 * 1000;

  const groups: Record<DateGroupLabel, Bookmark[]> = {
    Today: [],
    Yesterday: [],
    'This week': [],
    Earlier: [],
  };

  const sorted = sortBookmarks(items, 'newest');
  for (const item of sorted) {
    if (item.createdAt >= todayMs) {
      groups.Today.push(item);
    } else if (item.createdAt >= yesterdayMs) {
      groups.Yesterday.push(item);
    } else if (item.createdAt >= weekMs) {
      groups['This week'].push(item);
    } else {
      groups.Earlier.push(item);
    }
  }

  const order: DateGroupLabel[] = ['Today', 'Yesterday', 'This week', 'Earlier'];
  return order
    .filter((label) => groups[label].length > 0)
    .map((label) => ({ label, items: groups[label] }));
}
