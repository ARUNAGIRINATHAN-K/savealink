import { useEffect, useState } from 'react';
import { getImageBlobUrl } from '../services/imageService';

export function useImageBlobUrl(
  imageId: string | null | undefined,
  preferThumbnail = true
): string | null {
  const [objectUrl, setObjectUrl] = useState<string | null>(null);

  useEffect(() => {
    if (!imageId) {
      setObjectUrl(null);
      return;
    }

    let revoked = false;
    let currentUrl: string | null = null;

    getImageBlobUrl(imageId, preferThumbnail).then((url) => {
      if (revoked) {
        if (url) URL.revokeObjectURL(url);
        return;
      }
      currentUrl = url;
      setObjectUrl(url);
    });

    return () => {
      revoked = true;
      if (currentUrl) {
        URL.revokeObjectURL(currentUrl);
      }
    };
  }, [imageId, preferThumbnail]);

  return objectUrl;
}
