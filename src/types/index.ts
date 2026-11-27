export type ContentCategory =
  | 'website'
  | 'article'
  | 'video'
  | 'image'
  | 'resource'
  | 'shopping'
  | 'learning'
  | 'inspiration'
  | 'research'
  | 'other';

export type ItemKind = 'link' | 'image';

export type ThemePreference = 'light' | 'dark' | 'system';

export type ViewMode = 'grid' | 'list';

export type SortOption =
  | 'newest'
  | 'oldest'
  | 'alpha-asc'
  | 'alpha-desc'
  | 'updated';

export type CardDensity = 'comfortable' | 'compact';

export interface Bookmark {
  id: string;
  title: string;
  url: string;
  normalizedUrl: string;
  domain: string;
  description: string;
  thumbnailUrl: string;
  faviconUrl: string;
  category: ContentCategory;
  kind: ItemKind;
  collectionId: string | null;
  tags: string[];
  notes: string;
  isFavorite: boolean;
  imageId?: string | null;
  sourceInfo?: string;
  createdAt: number;
  updatedAt: number;
  deletedAt: number | null;
}

export interface Collection {
  id: string;
  name: string;
  description: string;
  coverImage: string;
  color: string;
  isDefault?: boolean;
  createdAt: number;
  updatedAt: number;
}

export interface TagRecord {
  id: string;
  name: string;
  createdAt: number;
}

export interface BookmarkTag {
  id: string;
  bookmarkId: string;
  tagId: string;
}

export interface ImageRecord {
  id: string;
  bookmarkId: string | null;
  fileName: string;
  mimeType: string;
  sizeBytes: number;
  width: number;
  height: number;
  blob?: Blob;
  thumbnailBlob?: Blob;
  sourceUrl?: string;
  createdAt: number;
}

export interface AppSettings {
  id: 'app-settings';
  theme: ThemePreference;
  defaultView: ViewMode;
  defaultSort: SortOption;
  cardDensity: CardDensity;
  sidebarCollapsed: boolean;
  recentSearches: string[];
  onboardingDismissed: boolean;
  updatedAt: number;
}

export interface MetadataResult {
  title: string;
  description: string;
  thumbnailUrl: string;
  faviconUrl: string;
  suggestedCategory: ContentCategory;
  domain: string;
  fetchedFromNetwork: boolean;
  warning?: string;
}

export interface FilterCriteria {
  query: string;
  kind?: ItemKind | 'all';
  collectionId?: string | 'all' | 'unorganized';
  tag?: string | 'all';
  category?: ContentCategory | 'all';
  favoritesOnly?: boolean;
  recentDays?: number;
  includeDeleted?: boolean;
  onlyDeleted?: boolean;
  sortBy: SortOption;
}

export interface ExportPayload {
  app: 'savealink';
  version: string;
  exportedAt: number;
  bookmarks: Bookmark[];
  collections: Collection[];
  tags: TagRecord[];
  bookmarkTags: BookmarkTag[];
  settings?: Partial<AppSettings>;
  embeddedImages?: Array<{
    id: string;
    fileName: string;
    mimeType: string;
    width: number;
    height: number;
    sizeBytes: number;
    dataUrl: string;
  }>;
}

export interface StorageStats {
  bookmarkCount: number;
  imageCount: number;
  collectionCount: number;
  estimatedImageBytes: number;
  totalUsedBytes: number | null;
  totalQuotaBytes: number | null;
}

export interface DuplicateMatch {
  existing: Bookmark;
  matchType: 'exact-url' | 'normalized-url';
}
