import React from 'react';
import { BookmarkCollectionView } from '../components/bookmarks/BookmarkCollectionView';

export function Links() {
  return (
    <BookmarkCollectionView
      title="Links"
      subtitle="Websites, articles, documentation, videos, and online resources."
      fixedKind="link"
      hideKindFilter
      emptyTitle="No saved links yet"
      emptyDescription="Save any website, article, or video URL to build your searchable link library."
    />
  );
}
