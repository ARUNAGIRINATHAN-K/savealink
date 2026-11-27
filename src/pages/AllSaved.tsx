import React from 'react';
import { BookmarkCollectionView } from '../components/bookmarks/BookmarkCollectionView';

export function AllSaved() {
  return (
    <BookmarkCollectionView
      title="All Saved"
      subtitle="Every link, article, video, and image stored in your personal library."
    />
  );
}
