import React from 'react';
import { BookmarkCollectionView } from '../components/bookmarks/BookmarkCollectionView';

export function Favorites() {
  return (
    <BookmarkCollectionView
      title="Favorites"
      subtitle="Your starred links, articles, and visual references."
      fixedFavoritesOnly
      hideFavoritesToggle
      emptyTitle="No favorites yet"
      emptyDescription="Star any bookmark or image to pin it here for quick access."
    />
  );
}
