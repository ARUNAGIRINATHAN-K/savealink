import { AppSettings, Bookmark, BookmarkTag, Collection, TagRecord } from '../types';
import { db } from './db';

const INIT_FLAG_KEY = 'savealink_initialized_v1';

export const DEFAULT_SETTINGS: AppSettings = {
  id: 'app-settings',
  theme: 'light',
  defaultView: 'grid',
  defaultSort: 'newest',
  cardDensity: 'comfortable',
  sidebarCollapsed: false,
  recentSearches: [],
  onboardingDismissed: false,
  updatedAt: Date.now(),
};

export function createDefaultCollections(now = Date.now()): Collection[] {
  return [
    {
      id: 'col_inspiration',
      name: 'Inspiration',
      description: 'Visual references, architecture, typography, and creative studies.',
      coverImage: '/src/assets/images/seed_design_studio_1795800335076.jpg',
      color: '#4F46E5',
      isDefault: true,
      createdAt: now - 86400000 * 6,
      updatedAt: now - 86400000 * 6,
    },
    {
      id: 'col_technology',
      name: 'Technology',
      description: 'Engineering docs, open-source tools, and software architecture.',
      coverImage: '/src/assets/images/seed_tech_minimal_1795800335376.jpg',
      color: '#2563EB',
      isDefault: true,
      createdAt: now - 86400000 * 5,
      updatedAt: now - 86400000 * 5,
    },
    {
      id: 'col_learning',
      name: 'Learning',
      description: 'Guides, tutorials, courses, and foundational references.',
      coverImage: '',
      color: '#7C3AED',
      isDefault: true,
      createdAt: now - 86400000 * 4,
      updatedAt: now - 86400000 * 4,
    },
    {
      id: 'col_work',
      name: 'Work',
      description: 'Active projects, specifications, and team workflows.',
      coverImage: '',
      color: '#0284C7',
      isDefault: true,
      createdAt: now - 86400000 * 4,
      updatedAt: now - 86400000 * 4,
    },
    {
      id: 'col_personal',
      name: 'Personal',
      description: 'Everyday utilities, hobbies, and personal notes.',
      coverImage: '',
      color: '#6366F1',
      isDefault: true,
      createdAt: now - 86400000 * 3,
      updatedAt: now - 86400000 * 3,
    },
    {
      id: 'col_travel',
      name: 'Travel',
      description: 'Destinations, itineraries, and coastal stays.',
      coverImage: '/src/assets/images/seed_travel_coast_1795800335447.jpg',
      color: '#0D9488',
      isDefault: true,
      createdAt: now - 86400000 * 3,
      updatedAt: now - 86400000 * 3,
    },
    {
      id: 'col_shopping',
      name: 'Shopping',
      description: 'Wishlists, workspace gear, and thoughtfully designed goods.',
      coverImage: '',
      color: '#9333EA',
      isDefault: true,
      createdAt: now - 86400000 * 2,
      updatedAt: now - 86400000 * 2,
    },
    {
      id: 'col_reading',
      name: 'Reading',
      description: 'Longform essays, books, and weekend reading lists.',
      coverImage: '/src/assets/images/seed_reading_library_1795800336293.jpg',
      color: '#4338CA',
      isDefault: true,
      createdAt: now - 86400000 * 1,
      updatedAt: now - 86400000 * 1,
    },
  ];
}

function createStarterBookmarks(now = Date.now()): Bookmark[] {
  return [
    {
      id: 'bm_seed_react',
      title: 'React — The library for web and native user interfaces',
      url: 'https://react.dev/',
      normalizedUrl: 'https://react.dev',
      domain: 'react.dev',
      description: 'Official documentation, interactive tutorials, and component architecture guides for React.',
      thumbnailUrl: '/src/assets/images/seed_tech_minimal_1795800335376.jpg',
      faviconUrl: '',
      category: 'learning',
      kind: 'link',
      collectionId: 'col_technology',
      tags: ['react', 'frontend', 'docs'],
      notes: 'Reference for server and client composition patterns.',
      isFavorite: true,
      createdAt: now - 1000 * 60 * 35,
      updatedAt: now - 1000 * 60 * 35,
      deletedAt: null,
    },
    {
      id: 'bm_seed_studio_img',
      title: 'Travertine Studio Desk & Morning Light',
      url: '/src/assets/images/seed_design_studio_1795800335076.jpg',
      normalizedUrl: '/src/assets/images/seed_design_studio_1795800335076.jpg',
      domain: 'local-library',
      description: 'Architectural workspace reference showing natural travertine texture and morning shadows.',
      thumbnailUrl: '/src/assets/images/seed_design_studio_1795800335076.jpg',
      faviconUrl: '',
      category: 'image',
      kind: 'image',
      collectionId: 'col_inspiration',
      tags: ['architecture', 'workspace', 'interior'],
      notes: 'Color palette inspiration for studio desk setup.',
      isFavorite: true,
      createdAt: now - 1000 * 60 * 120,
      updatedAt: now - 1000 * 60 * 120,
      deletedAt: null,
    },
    {
      id: 'bm_seed_coast_img',
      title: 'Mediterranean Cliffside Village at Golden Hour',
      url: '/src/assets/images/seed_travel_coast_1795800335447.jpg',
      normalizedUrl: '/src/assets/images/seed_travel_coast_1795800335447.jpg',
      domain: 'local-library',
      description: 'Coastal terrace study saved for summer itinerary planning.',
      thumbnailUrl: '/src/assets/images/seed_travel_coast_1795800335447.jpg',
      faviconUrl: '',
      category: 'image',
      kind: 'image',
      collectionId: 'col_travel',
      tags: ['travel', 'coast', 'photography'],
      notes: 'Bookmark coastal walking paths and viewpoints.',
      isFavorite: false,
      createdAt: now - 86400000,
      updatedAt: now - 86400000,
      deletedAt: null,
    },
    {
      id: 'bm_seed_reading_img',
      title: 'Minimalist Oak Reading Corner & Design Monograph Stack',
      url: '/src/assets/images/seed_reading_library_1795800336293.jpg',
      normalizedUrl: '/src/assets/images/seed_reading_library_1795800336293.jpg',
      domain: 'local-library',
      description: 'Curated reading nook inspiration with Bauhaus and Scandinavian design volumes.',
      thumbnailUrl: '/src/assets/images/seed_reading_library_1795800336293.jpg',
      faviconUrl: '',
      category: 'image',
      kind: 'image',
      collectionId: 'col_reading',
      tags: ['books', 'design', 'minimalism'],
      notes: 'Pick up Bauhaus architecture monograph next month.',
      isFavorite: true,
      createdAt: now - 86400000 * 2,
      updatedAt: now - 86400000 * 2,
      deletedAt: null,
    },
    {
      id: 'bm_seed_mdn',
      title: 'MDN Web Docs — IndexedDB API Reference',
      url: 'https://developer.mozilla.org/en-US/docs/Web/API/IndexedDB_API',
      normalizedUrl: 'https://developer.mozilla.org/en-us/docs/web/api/indexeddb_api',
      domain: 'developer.mozilla.org',
      description: 'Client-side structured storage guide for large datasets, indexes, and binary blobs.',
      thumbnailUrl: '',
      faviconUrl: '',
      category: 'research',
      kind: 'link',
      collectionId: 'col_learning',
      tags: ['indexeddb', 'storage', 'web-api'],
      notes: 'Useful for offline-first local storage architecture.',
      isFavorite: false,
      createdAt: now - 86400000 * 3,
      updatedAt: now - 86400000 * 3,
      deletedAt: null,
    },
    {
      id: 'bm_seed_tailwind',
      title: 'Tailwind CSS — Rapidly build modern websites',
      url: 'https://tailwindcss.com/',
      normalizedUrl: 'https://tailwindcss.com',
      domain: 'tailwindcss.com',
      description: 'Utility-first CSS framework with modern design tokens, dark mode variants, and grid utilities.',
      thumbnailUrl: '',
      faviconUrl: '',
      category: 'resource',
      kind: 'link',
      collectionId: 'col_work',
      tags: ['css', 'design-system', 'ui'],
      notes: 'Check v4 custom-variant syntax for dual theme switching.',
      isFavorite: false,
      createdAt: now - 86400000 * 4,
      updatedAt: now - 86400000 * 4,
      deletedAt: null,
    },
  ];
}

export async function initializeDatabase(): Promise<void> {
  const existingSettings = await db.settings.get('app-settings');
  if (!existingSettings) {
    await db.settings.put({ ...DEFAULT_SETTINGS, updatedAt: Date.now() });
  } else if (existingSettings.theme !== 'light') {
    await db.settings.put({ ...existingSettings, theme: 'light', updatedAt: Date.now() });
  }

  const alreadyInitialized =
    typeof window !== 'undefined' && window.localStorage.getItem(INIT_FLAG_KEY) === 'true';

  const colCount = await db.collections.count();
  const bmCount = await db.bookmarks.count();

  if (!alreadyInitialized && colCount === 0 && bmCount === 0) {
    const now = Date.now();
    const collections = createDefaultCollections(now);
    const bookmarks = createStarterBookmarks(now);

    const tagMap = new Map<string, TagRecord>();
    const bookmarkTags: BookmarkTag[] = [];

    for (const bm of bookmarks) {
      for (const tagName of bm.tags) {
        let tagRec = tagMap.get(tagName);
        if (!tagRec) {
          tagRec = {
            id: `tag_${tagName}`,
            name: tagName,
            createdAt: now,
          };
          tagMap.set(tagName, tagRec);
        }
        bookmarkTags.push({
          id: `bt_${bm.id}_${tagRec.id}`,
          bookmarkId: bm.id,
          tagId: tagRec.id,
        });
      }
    }

    await db.transaction(
      'rw',
      [db.collections, db.bookmarks, db.tags, db.bookmarkTags],
      async () => {
        await db.collections.bulkPut(collections);
        await db.bookmarks.bulkPut(bookmarks);
        await db.tags.bulkPut(Array.from(tagMap.values()));
        await db.bookmarkTags.bulkPut(bookmarkTags);
      }
    );

    if (typeof window !== 'undefined') {
      window.localStorage.setItem(INIT_FLAG_KEY, 'true');
    }
  } else if (typeof window !== 'undefined' && (colCount > 0 || bmCount > 0)) {
    window.localStorage.setItem(INIT_FLAG_KEY, 'true');
  }
}

export function markInitialized(): void {
  if (typeof window !== 'undefined') {
    window.localStorage.setItem(INIT_FLAG_KEY, 'true');
  }
}
