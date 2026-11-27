import test from 'node:test';
import assert from 'node:assert/strict';
import {
  validateAndNormalizeUrl,
  isSafeHttpUrl,
  inferCategoryFromUrl,
  deriveFallbackTitle,
} from './url';

test('validateAndNormalizeUrl accepts valid https URLs and strips tracking params', () => {
  const res = validateAndNormalizeUrl('https://www.Example.com/docs/intro/?utm_source=x&id=42#top');
  assert.equal(res.valid, true);
  assert.equal(res.domain, 'example.com');
  assert.equal(res.normalizedUrl, 'https://example.com/docs/intro?id=42');
});

test('validateAndNormalizeUrl adds https when protocol is omitted', () => {
  const res = validateAndNormalizeUrl('react.dev/learn');
  assert.equal(res.valid, true);
  assert.equal(res.sanitizedUrl, 'https://react.dev/learn');
  assert.equal(res.domain, 'react.dev');
});

test('validateAndNormalizeUrl rejects javascript: and malformed URLs', () => {
  const xss = validateAndNormalizeUrl('javascript:alert(1)');
  assert.equal(xss.valid, false);
  const empty = validateAndNormalizeUrl('   ');
  assert.equal(empty.valid, false);
  const bad = validateAndNormalizeUrl('notadomain');
  assert.equal(bad.valid, false);
});

test('isSafeHttpUrl allows http/https and generated assets, rejects javascript:', () => {
  assert.equal(isSafeHttpUrl('https://example.com'), true);
  assert.equal(isSafeHttpUrl('/src/assets/images/test.jpg'), true);
  assert.equal(isSafeHttpUrl('javascript:void(0)'), false);
  assert.equal(isSafeHttpUrl('data:text/html,<script>'), false);
});

test('inferCategoryFromUrl detects videos, images, learning, and articles', () => {
  assert.equal(inferCategoryFromUrl('https://www.youtube.com/watch?v=123'), 'video');
  assert.equal(inferCategoryFromUrl('https://cdn.site.com/photo.webp'), 'image');
  assert.equal(inferCategoryFromUrl('https://developer.mozilla.org/en-US/docs/Web'), 'learning');
  assert.equal(inferCategoryFromUrl('https://substack.com/p/design-notes'), 'article');
});

test('deriveFallbackTitle formats readable title from URL path', () => {
  assert.equal(deriveFallbackTitle('https://react.dev/reference/react-dom'), 'React Dom — react.dev');
});
