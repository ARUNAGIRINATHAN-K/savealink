import React, { useState } from 'react';
import { Bookmark as BookmarkIcon, BookOpen, Compass, Film, Image as ImageIcon, Layers, ShoppingBag } from 'lucide-react';
import { useImageBlobUrl } from '../../hooks/useObjectUrl';
import { Bookmark } from '../../types';

interface BookmarkImageProps {
  bookmark: Bookmark;
  preferThumbnail?: boolean;
  className?: string;
  alt?: string;
}

const CATEGORY_SURFACES: Record<string, string> = {
  website: 'from-slate-50 via-slate-100/70 to-indigo-50/40 dark:from-slate-800/90 dark:via-slate-900 dark:to-indigo-950/30',
  article: 'from-slate-50 via-zinc-100/70 to-slate-100 dark:from-slate-800/90 dark:via-slate-900 dark:to-slate-950',
  video: 'from-slate-50 via-indigo-50/40 to-slate-100 dark:from-indigo-950/40 dark:via-slate-900 dark:to-slate-900',
  image: 'from-slate-50 via-sky-50/40 to-slate-100 dark:from-slate-800/90 dark:via-sky-950/30 dark:to-slate-900',
  resource: 'from-slate-50 via-slate-100/80 to-blue-50/40 dark:from-slate-800/90 dark:via-slate-900 dark:to-indigo-950/30',
  shopping: 'from-slate-50 via-purple-50/30 to-slate-100 dark:from-purple-950/30 dark:via-slate-900 dark:to-slate-900',
  learning: 'from-slate-50 via-indigo-50/35 to-slate-100 dark:from-indigo-950/35 dark:via-slate-900 dark:to-slate-900',
  inspiration: 'from-slate-50 via-violet-50/35 to-slate-100 dark:from-violet-950/35 dark:via-slate-900 dark:to-slate-900',
  research: 'from-slate-50 via-sky-50/35 to-slate-100 dark:from-slate-800/90 dark:via-sky-950/30 dark:to-slate-900',
  other: 'from-slate-50 to-slate-100 dark:from-slate-800/90 dark:to-slate-900',
};

function CategoryGlyph({ category }: { category: Bookmark['category'] }) {
  const cls = 'w-5.5 h-5.5 stroke-[1.65] text-slate-600 dark:text-slate-300';
  switch (category) {
    case 'video':
      return <Film className={cls} />;
    case 'image':
      return <ImageIcon className={cls} />;
    case 'article':
    case 'learning':
      return <BookOpen className={cls} />;
    case 'shopping':
      return <ShoppingBag className={cls} />;
    case 'inspiration':
      return <Compass className={cls} />;
    case 'resource':
    case 'research':
      return <Layers className={cls} />;
    default:
      return <BookmarkIcon className={cls} />;
  }
}

export function BookmarkImage({
  bookmark,
  preferThumbnail = true,
  className = 'w-full h-full object-cover',
  alt,
}: BookmarkImageProps) {
  const blobUrl = useImageBlobUrl(bookmark.imageId, preferThumbnail);
  const [failedUrl, setFailedUrl] = useState<string | null>(null);

  const src =
    blobUrl ||
    (bookmark.thumbnailUrl && bookmark.thumbnailUrl !== failedUrl
      ? bookmark.thumbnailUrl
      : bookmark.kind === 'image' &&
          !bookmark.url.startsWith('savealink-image://') &&
          bookmark.url !== failedUrl
        ? bookmark.url
        : null);

  if (src) {
    return (
      <img
        src={src}
        alt={alt ?? bookmark.title}
        loading="lazy"
        referrerPolicy="no-referrer"
        onError={() => setFailedUrl(src)}
        className={className}
      />
    );
  }

  const grad = CATEGORY_SURFACES[bookmark.category] ?? CATEGORY_SURFACES.website;

  return (
    <div
      className={`w-full h-full bg-linear-to-br ${grad} flex flex-col items-center justify-center p-4 text-center select-none`}
      aria-hidden="true"
    >
      <div className="w-10 h-10 rounded-xl bg-white dark:bg-slate-900/90 border border-slate-200/80 dark:border-slate-700/70 shadow-2xs flex items-center justify-center mb-2">
        <CategoryGlyph category={bookmark.category} />
      </div>
      <span className="font-mono text-[11px] font-medium text-slate-500 dark:text-slate-400 truncate max-w-full px-2">
        {bookmark.domain || bookmark.category}
      </span>
    </div>
  );
}
