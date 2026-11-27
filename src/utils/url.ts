import { ContentCategory } from '../types';

const TRACKING_PARAMS = new Set([
  'utm_source',
  'utm_medium',
  'utm_campaign',
  'utm_term',
  'utm_content',
  'fbclid',
  'gclid',
  'ref',
]);

export interface UrlValidationResult {
  valid: boolean;
  sanitizedUrl: string;
  normalizedUrl: string;
  domain: string;
  error?: string;
}

/**
 * Validates and normalizes HTTP/HTTPS URLs.
 * Rejects javascript:, data:, file:, or malformed URLs.
 */
export function validateAndNormalizeUrl(rawInput: string): UrlValidationResult {
  const trimmed = rawInput.trim();
  if (!trimmed) {
    return {
      valid: false,
      sanitizedUrl: '',
      normalizedUrl: '',
      domain: '',
      error: 'Please enter a URL.',
    };
  }

  // Explicitly block dangerous protocols
  const lower = trimmed.toLowerCase();
  if (
    lower.startsWith('javascript:') ||
    lower.startsWith('data:') ||
    lower.startsWith('vbscript:') ||
    lower.startsWith('file:')
  ) {
    return {
      valid: false,
      sanitizedUrl: '',
      normalizedUrl: '',
      domain: '',
      error: 'Only HTTP and HTTPS web links are supported.',
    };
  }

  const candidate = /^https?:\/\//i.test(trimmed)
    ? trimmed
    : trimmed.includes('://')
      ? trimmed
      : `https://${trimmed}`;

  try {
    const parsed = new URL(candidate);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      return {
        valid: false,
        sanitizedUrl: '',
        normalizedUrl: '',
        domain: '',
        error: 'Only HTTP and HTTPS URLs are allowed.',
      };
    }

    if (!parsed.hostname || !parsed.hostname.includes('.')) {
      return {
        valid: false,
        sanitizedUrl: '',
        normalizedUrl: '',
        domain: '',
        error: 'Please enter a valid domain name (e.g. https://example.com).',
      };
    }

    const sanitizedUrl = parsed.toString();
    const domain = parsed.hostname.replace(/^www\./i, '').toLowerCase();

    // Normalized URL for duplicate detection
    const norm = new URL(sanitizedUrl);
    norm.hash = '';
    for (const key of Array.from(norm.searchParams.keys())) {
      if (TRACKING_PARAMS.has(key.toLowerCase())) {
        norm.searchParams.delete(key);
      }
    }
    norm.searchParams.sort();
    let pathname = norm.pathname.replace(/\/+$/, '');
    if (!pathname) pathname = '';
    const normalizedUrl = `${norm.protocol}//${domain}${pathname}${norm.search}`;

    return {
      valid: true,
      sanitizedUrl,
      normalizedUrl,
      domain,
    };
  } catch {
    return {
      valid: false,
      sanitizedUrl: '',
      normalizedUrl: '',
      domain: '',
      error: 'Please enter a valid web address.',
    };
  }
}

export function isSafeHttpUrl(url: string | undefined | null): boolean {
  if (!url) return false;
  const trimmed = url.trim();
  if (trimmed.startsWith('/src/assets/')) return true;
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'http:' || parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

export function extractDomain(url: string): string {
  if (url.startsWith('/src/assets/')) return 'local-library';
  if (url.startsWith('savealink-image://')) return 'uploaded-image';
  try {
    const parsed = new URL(url);
    return parsed.hostname.replace(/^www\./i, '').toLowerCase();
  } catch {
    return '';
  }
}

export function isLikelyImageUrl(url: string): boolean {
  try {
    const parsed = new URL(url);
    return /\.(jpe?g|png|webp|gif|avif|svg)(\?.*)?$/i.test(parsed.pathname);
  } catch {
    return /\.(jpe?g|png|webp|gif|avif|svg)(\?.*)?$/i.test(url);
  }
}

export function inferCategoryFromUrl(url: string, title = ''): ContentCategory {
  const lower = `${url} ${title}`.toLowerCase();
  if (isLikelyImageUrl(url)) return 'image';
  if (
    lower.includes('youtube.com') ||
    lower.includes('youtu.be') ||
    lower.includes('vimeo.com') ||
    lower.includes('twitch.tv') ||
    lower.includes('/video')
  ) {
    return 'video';
  }
  if (
    lower.includes('arxiv.org') ||
    lower.includes('scholar.google') ||
    lower.includes('nature.com') ||
    lower.includes('wikipedia.org') ||
    lower.includes('research')
  ) {
    return 'research';
  }
  if (
    lower.includes('coursera.org') ||
    lower.includes('udemy.com') ||
    lower.includes('khanacademy.org') ||
    lower.includes('docs.') ||
    lower.includes('developer.mozilla.org') ||
    lower.includes('tutorial') ||
    lower.includes('guide') ||
    lower.includes('learn')
  ) {
    return 'learning';
  }
  if (
    lower.includes('amazon.') ||
    lower.includes('shop') ||
    lower.includes('store') ||
    lower.includes('product') ||
    lower.includes('etsy.com')
  ) {
    return 'shopping';
  }
  if (
    lower.includes('medium.com') ||
    lower.includes('substack.com') ||
    lower.includes('/blog') ||
    lower.includes('/article') ||
    lower.includes('news')
  ) {
    return 'article';
  }
  if (
    lower.includes('dribbble.com') ||
    lower.includes('behance.net') ||
    lower.includes('pinterest.') ||
    lower.includes('awwwards.com') ||
    lower.includes('design')
  ) {
    return 'inspiration';
  }
  if (
    lower.includes('github.com') ||
    lower.includes('npmjs.com') ||
    lower.includes('figma.com') ||
    lower.includes('tools') ||
    lower.includes('resource')
  ) {
    return 'resource';
  }
  return 'website';
}

export function deriveFallbackTitle(url: string): string {
  try {
    const parsed = new URL(url);
    const domain = parsed.hostname.replace(/^www\./i, '');
    const pathParts = parsed.pathname
      .split('/')
      .filter(Boolean)
      .map((seg) => decodeURIComponent(seg).replace(/[-_]+/g, ' ').replace(/\.\w+$/, ''));
    if (pathParts.length > 0) {
      const last = pathParts[pathParts.length - 1];
      if (last.length > 2) {
        const formatted = last.replace(/\b\w/g, (c) => c.toUpperCase());
        return `${formatted} — ${domain}`;
      }
    }
    return domain;
  } catch {
    return url;
  }
}
