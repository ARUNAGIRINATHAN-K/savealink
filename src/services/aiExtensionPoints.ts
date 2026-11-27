import { Bookmark, Collection, ContentCategory } from '../types';

/**
 * Future AI Extension Contracts (Opt-In Only).
 *
 * Per savealink privacy architecture, the core application runs 100% locally in
 * IndexedDB with zero external AI calls or API key requirements.
 * Future optional intelligence plugins can implement this interface when
 * explicitly enabled by the user.
 */
export interface BookmarkIntelligenceProvider {
  readonly id: string;
  readonly displayName: string;
  suggestCategory?(bookmark: Pick<Bookmark, 'title' | 'url' | 'description'>): Promise<ContentCategory>;
  suggestTags?(bookmark: Pick<Bookmark, 'title' | 'url' | 'description'>): Promise<string[]>;
  summarizeBookmark?(bookmark: Bookmark): Promise<string>;
  recommendCollection?(
    bookmark: Pick<Bookmark, 'title' | 'url' | 'description' | 'tags'>,
    collections: Collection[]
  ): Promise<string | null>;
}

/**
 * Future Cloud Sync Adapter Contract.
 * Allows plugging in an optional encrypted remote sync backend later
 * without changing local IndexedDB CRUD or UI components.
 */
export interface CloudSyncAdapter {
  readonly enabled: boolean;
  pushChanges?(sinceTimestamp: number): Promise<void>;
  pullChanges?(sinceTimestamp: number): Promise<void>;
}
