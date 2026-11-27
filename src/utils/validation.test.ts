import test from 'node:test';
import assert from 'node:assert/strict';
import { validateImageFile, parseTagsInput, validateImportPayload } from './validation';

test('validateImageFile accepts valid JPG/PNG/WebP/GIF and rejects oversized/invalid files', () => {
  assert.equal(validateImageFile({ type: 'image/png', size: 1024, name: 'photo.png' }).valid, true);
  assert.equal(validateImageFile({ type: 'image/svg+xml', size: 512, name: 'icon.svg' }).valid, false);
  assert.equal(validateImageFile({ type: 'image/jpeg', size: 20 * 1024 * 1024, name: 'huge.jpg' }).valid, false);
});

test('parseTagsInput deduplicates, trims, and strips # prefix', () => {
  assert.deepEqual(parseTagsInput('#Design, ui, design,  UX '), ['design', 'ui', 'ux']);
});

test('validateImportPayload accepts valid savealink JSON and rejects malformed or unsafe URLs', () => {
  const good = validateImportPayload({
    app: 'savealink',
    version: '1.0.0',
    bookmarks: [
      {
        id: 'b1',
        title: 'Example',
        url: 'https://example.com',
      },
    ],
    collections: [{ id: 'c1', name: 'Work' }],
  });
  assert.equal(good.valid, true);
  assert.equal(good.payload?.bookmarks.length, 1);

  const badUrl = validateImportPayload({
    bookmarks: [{ id: 'b1', title: 'Bad', url: 'javascript:alert(1)' }],
    collections: [],
  });
  assert.equal(badUrl.valid, false);

  const withImages = validateImportPayload({
    bookmarks: [{ id: 'b1', title: 'Pic', url: 'savealink-image://img_1', kind: 'image', imageId: 'img_1' }],
    collections: [],
    embeddedImages: [
      { id: 'img_1', fileName: 'ok.png', mimeType: 'image/png', width: 10, height: 10, sizeBytes: 10, dataUrl: 'data:image/png;base64,AAAA' },
      { id: 'img_2', fileName: 'xss.html', mimeType: 'text/html', width: 10, height: 10, sizeBytes: 10, dataUrl: 'data:text/html;base64,PHNjcmlwdD4=' },
    ],
  });
  assert.equal(withImages.valid, true);
  assert.equal(withImages.payload?.embeddedImages?.length, 1);
  assert.equal(withImages.payload?.embeddedImages?.[0].id, 'img_1');

  const malformed = validateImportPayload('not-json');
  assert.equal(malformed.valid, false);
});
