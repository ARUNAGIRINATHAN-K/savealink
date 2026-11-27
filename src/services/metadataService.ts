import { MetadataResult } from '../types';
import {
  deriveFallbackTitle,
  inferCategoryFromUrl,
  isLikelyImageUrl,
  isSafeHttpUrl,
  validateAndNormalizeUrl,
} from '../utils/url';

function resolveMaybeRelativeUrl(raw: string | null | undefined, baseUrl: string): string {
  if (!raw) return '';
  try {
    const resolved = new URL(raw.trim(), baseUrl).toString();
    return isSafeHttpUrl(resolved) ? resolved : '';
  } catch {
    return '';
  }
}

function parseHtmlMetadata(html: string, baseUrl: string): Partial<MetadataResult> {
  const parser = new DOMParser();
  const doc = parser.parseFromString(html, 'text/html');

  const getMeta = (selectors: string[]): string => {
    for (const sel of selectors) {
      const el = doc.querySelector(sel);
      const content = el?.getAttribute('content')?.trim();
      if (content) return content;
    }
    return '';
  };

  const title =
    getMeta(['meta[property="og:title"]', 'meta[name="twitter:title"]']) ||
    doc.querySelector('title')?.textContent?.trim() ||
    '';

  const description = getMeta([
    'meta[property="og:description"]',
    'meta[name="twitter:description"]',
    'meta[name="description"]',
  ]);

  const rawOgImage = getMeta([
    'meta[property="og:image"]',
    'meta[name="twitter:image"]',
    'meta[property="og:image:url"]',
  ]);

  const iconEl =
    doc.querySelector('link[rel="icon"]') ||
    doc.querySelector('link[rel="shortcut icon"]') ||
    doc.querySelector('link[rel="apple-touch-icon"]');
  const rawFavicon = iconEl?.getAttribute('href');

  return {
    title,
    description,
    thumbnailUrl: resolveMaybeRelativeUrl(rawOgImage, baseUrl),
    faviconUrl: resolveMaybeRelativeUrl(rawFavicon, baseUrl),
  };
}

/**
 * Attempts to retrieve website metadata safely in the browser.
 * Because browsers enforce CORS on third-party sites, fetch may fail;
 * we never fabricate retrieved metadata and instead provide transparent fallback values.
 */
export async function fetchWebsiteMetadata(rawUrl: string): Promise<MetadataResult> {
  const validation = validateAndNormalizeUrl(rawUrl);
  if (!validation.valid) {
    throw new Error(validation.error ?? 'Invalid URL');
  }

  const targetUrl = validation.sanitizedUrl;
  const domain = validation.domain;
  const fallbackTitle = deriveFallbackTitle(targetUrl);
  const suggestedCategory = inferCategoryFromUrl(targetUrl);
  const defaultFavicon = `https://www.google.com/s2/favicons?domain=${encodeURIComponent(domain)}&sz=64`;

  // Direct image URL: preview is the image itself
  if (isLikelyImageUrl(targetUrl)) {
    return {
      title: fallbackTitle,
      description: '',
      thumbnailUrl: targetUrl,
      faviconUrl: defaultFavicon,
      suggestedCategory: 'image',
      domain,
      fetchedFromNetwork: false,
    };
  }

  // Attempt direct browser fetch with short timeout (works for CORS-enabled pages/APIs)
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), 3500);

  try {
    const response = await fetch(targetUrl, {
      method: 'GET',
      mode: 'cors',
      credentials: 'omit',
      signal: controller.signal,
    });
    clearTimeout(timeoutId);

    const contentType = response.headers.get('content-type') ?? '';
    if (response.ok && contentType.includes('image/')) {
      return {
        title: fallbackTitle,
        description: '',
        thumbnailUrl: targetUrl,
        faviconUrl: defaultFavicon,
        suggestedCategory: 'image',
        domain,
        fetchedFromNetwork: true,
      };
    }

    if (response.ok && contentType.includes('text/html')) {
      const text = await response.text();
      const parsed = parseHtmlMetadata(text.slice(0, 150000), targetUrl);
      const finalTitle = parsed.title || fallbackTitle;
      return {
        title: finalTitle,
        description: parsed.description || '',
        thumbnailUrl: parsed.thumbnailUrl || '',
        faviconUrl: parsed.faviconUrl || defaultFavicon,
        suggestedCategory: inferCategoryFromUrl(targetUrl, finalTitle),
        domain,
        fetchedFromNetwork: true,
      };
    }

    return {
      title: fallbackTitle,
      description: '',
      thumbnailUrl: '',
      faviconUrl: defaultFavicon,
      suggestedCategory,
      domain,
      fetchedFromNetwork: false,
      warning:
        'Website metadata could not be read automatically (non-HTML or restricted response). You can enter details manually.',
    };
  } catch {
    clearTimeout(timeoutId);
    return {
      title: fallbackTitle,
      description: '',
      thumbnailUrl: '',
      faviconUrl: defaultFavicon,
      suggestedCategory,
      domain,
      fetchedFromNetwork: false,
      warning:
        'Automatic metadata preview was blocked by the destination site’s CORS policy. Suggested title and category were derived from the URL—please review or edit freely.',
    };
  }
}
