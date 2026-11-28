# savealink

**Save what matters.** A modern personal bookmark and visual library built with React, TypeScript, Vite, Tailwind CSS, Supabase (PostgreSQL + Storage), and Dexie.js (IndexedDB local cache).

## Features

- **Cloud-backed shared workspace**: Bookmarks, collections, tags, notes, favorites, uploaded images, and workspace settings persist in Supabase PostgreSQL and Supabase Storage.
- **Local-first Dexie cache**: Fast reads, offline viewing of cached records, and a pending sync queue (`Synced`, `Syncing`, `Pending`, `Offline`, `Sync error`) when connectivity drops.
- **Image library & masonry grid**: Upload JPG, PNG, WebP, and GIF files up to 12 MB with magic-byte validation, client-side thumbnail generation, and separate Storage buckets (`library-images`, `bookmark-images`, `thumbnails`, `collection-covers`).
- **Collections & organization**: Custom collections with theme colors, sort ordering, and cloud-uploaded or preset cover images.
- **Fast search & multi-filters**: Global search (`Ctrl/Cmd + K`), match highlighting, category/tag/collection/favorites filters, and 5 sorting modes.
- **Local-to-cloud migration**: Non-destructive migration tool in **Settings** to transfer existing IndexedDB bookmarks, collections, tags, and image Blobs to Supabase with a detailed report and retry support.
- **Backup & restore**: Export your full library to JSON (with optional embedded images), export uploaded images as a ZIP archive, and import JSON backups in Merge or Replace mode.

## Architecture

- `src/utils/env.ts` & `src/utils/supabase.ts`: Environment validation and `@supabase/supabase-js` client singleton.
- `src/repositories/`: Supabase PostgREST data-access layer (`bookmarkRepository.ts`, `collectionRepository.ts`, `tagRepository.ts`, `assetRepository.ts`).
- `src/services/`: Business logic, Storage uploads/cleanup (`storageService.ts`, `assetService.ts`, `imageService.ts`), CRUD (`bookmarkService.ts`, `collectionService.ts`, `tagService.ts`), offline queue (`syncService.ts`), local-to-cloud migration (`migrationService.ts`), and JSON/ZIP backup (`importExportService.ts`).
- `src/database/`: Dexie `savealink_db` (`v2`) local cache and `syncQueue` store.
- `supabase/migrations/`: Idempotent PostgreSQL schema and Storage bucket SQL migrations.

## Supabase Setup

1. Create a project in [Supabase](https://supabase.com/).
2. Open the **SQL Editor** in your Supabase dashboard and run the migrations in order:
   - `supabase/migrations/001_initial_schema.sql` (creates `collections`, `assets`, `bookmarks`, `tags`, `bookmark_tags`, `workspace_settings`, indexes, triggers, and shared-workspace `anon` policies).
   - `supabase/migrations/002_storage_buckets.sql` (creates `bookmark-images`, `library-images`, `thumbnails`, `collection-covers` buckets with 12 MB limits, allowed image MIME types, and `anon` Storage policies).
3. Copy `.env.example` to `.env` and add your project URL and publishable key:

```env
VITE_SUPABASE_URL=https://your-project-ref.supabase.co
VITE_SUPABASE_PUBLISHABLE_KEY=sb_publishable_...
```

> `VITE_SUPABASE_ANON_KEY` is also supported as a fallback if your project uses legacy anon key naming.

## Local Development

```bash
npm install
npm run dev
```

Run type-checking, unit tests, and production build:

```bash
npm run lint
npm test
npm run build
```

## Local-to-Cloud Migration

If you previously used Savealink with browser-only IndexedDB storage:

1. Configure `.env` and run the SQL migrations in Supabase.
2. Open **Settings → Cloud Storage & Sync (Supabase)**.
3. Click **Migrate to cloud** to upload local collections, image Blobs, bookmarks, and tags.
4. Review the migration report (local IndexedDB data is preserved and never deleted automatically). Use **Retry failed** if any transient network errors occur.

## Backup & Restore

Export a JSON backup (optionally embedding uploaded images) or a ZIP archive of uploaded images from **Settings → Backup & Restore**. JSON imports support **Merge** (skips duplicate URLs) and **Replace** modes, and restore embedded images into Supabase Storage when online.

## Offline & Sync Behavior

- Cached records in IndexedDB (`savealink_db`) remain readable while offline.
- Bookmark, collection, tag, and settings mutations made offline are queued in `syncQueue` and replayed automatically when the browser regains connectivity.
- Note: Image file uploads require an active connection to upload to Supabase Storage; offline uploads are saved locally until migrated.

## Security Limitations

This implementation intentionally excludes authentication, login, and user-scoped authorization for a single shared workspace:

- Only the public/publishable key (`VITE_SUPABASE_PUBLISHABLE_KEY` / `VITE_SUPABASE_ANON_KEY`) is used in the frontend. Never expose `service_role` keys in client code or `.env`.
- Because `anon` policies are permissive for the shared workspace, **anyone with your Supabase URL and publishable/anon key can read, modify, or delete data**. Do not use this configuration as-is for private, multi-user production data.

## Production Build & Static Deployment

```bash
npm run build
```

Deploy the generated `dist/` folder to any static hosting provider and set `VITE_SUPABASE_URL` and `VITE_SUPABASE_PUBLISHABLE_KEY` in the host's environment variables:

- **Vercel**: Framework preset `Vite`, output directory `dist`, SPA rewrite `/(.*) -> /index.html`.
- **Netlify**: Build command `npm run build`, publish directory `dist`, `_redirects` rule `/* /index.html 200`.
- **Cloudflare Pages**: Build command `npm run build`, build output directory `dist`.

## Troubleshooting

- **"Local only" pill in TopBar**: Verify `.env` exists at the project root with valid `VITE_SUPABASE_URL` and `VITE_SUPABASE_PUBLISHABLE_KEY`, then restart `npm run dev`.
- **401 / 403 / permission errors**: Ensure both `001_initial_schema.sql` and `002_storage_buckets.sql` were executed in the Supabase SQL Editor.
- **Image upload rejected**: Ensure the file is a valid JPG, PNG, WebP, or GIF (matching its actual file header bytes) and is 12 MB or smaller.
