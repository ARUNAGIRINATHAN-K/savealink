# savealink

**Save what matters.** A modern, local-first personal bookmark and visual library built with React, TypeScript, Vite, Tailwind CSS, and Dexie.js (IndexedDB).

## Features

- **Zero-login instant workspace**: No account, password, or external sign-in required.
- **Persistent browser storage**: Bookmarks, collections, tags, notes, favorites, uploaded images (Blobs), and preferences persist locally via IndexedDB.
- **Image library & masonry grid**: Save image URLs or upload JPG, PNG, WebP, and GIF files up to 12 MB with thumbnail generation.
- **Collections & organization**: Pre-seeded starter collections plus unlimited custom collections with theme colors and cover images.
- **Fast search & multi-filters**: Global search (`Ctrl/Cmd + K`), match highlighting, category/tag/collection/favorites filters, and 5 sorting modes.
- **Backup & restore**: Export your full library to JSON (with optional embedded images), export uploaded images as a ZIP archive, and import JSON backups in Merge or Replace mode.

## Local Storage & Backup Recommendations

All data is stored locally in your browser's IndexedDB (`savealink_db`) on the current device and is **not** automatically synchronized between browsers or devices. Clearing browser site data will remove local bookmarks and images. Export a JSON backup regularly via **Settings → Backup & Restore**.

## Production Build & Static Deployment

```bash
npm install
npm run build
```

Deploy the generated `dist/` folder to any static hosting provider:

- **Vercel**: Framework preset `Vite`, output directory `dist`, SPA rewrite `/(.*) -> /index.html`.
- **Netlify**: Build command `npm run build`, publish directory `dist`, `_redirects` rule `/* /index.html 200`.
- **Cloudflare Pages**: Build command `npm run build`, build output directory `dist`.
