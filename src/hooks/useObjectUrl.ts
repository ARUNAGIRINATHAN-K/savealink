import { useEffect, useState } from 'react';
import { getImageBlobUrl } from '../services/imageService';

export function useImageBlobUrl(
  imageId: string | null | undefined,
  preferThumbnail = true
): string | null {
  const [resolvedUrl, setResolvedUrl] = useState<string | null>(null);

  useEffect(() => {
    if (!imageId) {
      setResolvedUrl(null);
      return;
    }

    let cancelled = false;
    let objectUrlToRevoke: string | null = null;

    getImageBlobUrl(imageId, preferThumbnail).then(({ url, isObjectUrl }) => {
      if (cancelled) {
        if (isObjectUrl && url) URL.revokeObjectURL(url);
        return;
      }
      if (isObjectUrl && url) {
        objectUrlToRevoke = url;
      }
      setResolvedUrl(url);
    });

    return () => {
      cancelled = true;
      if (objectUrlToRevoke) {
        URL.revokeObjectURL(objectUrlToRevoke);
      }
    };
  }, [imageId, preferThumbnail]);

  return resolvedUrl;
}
