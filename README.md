# savealink

**Save what matters.** A modern personal bookmark and visual library built with React, TypeScript, Vite, Tailwind CSS, and Supabase (PostgreSQL + Storage + Realtime).

## Features

- **100% Cloud-Based & Live**: Bookmarks, collections, tags, notes, favorites, uploaded images, and workspace settings persist directly in Supabase PostgreSQL and Supabase Storage with zero local browser database.
- **Live Realtime Sync**: Changes made in one browser tab or device propagate automatically to other open sessions via Supabase Realtime (`postgres_changes`).
- **Image library & masonry grid**: Upload JPG, PNG, WebP, and GIF files up to 12 MB with magic-byte validation, client-side thumbnail generation, and separate Storage buckets (`library-images`, `bookmark-images`, `thumbnails`, `collection-covers`).
- **Collections & organization**: Custom collections with theme colors, sort ordering, and cloud-uploaded or preset cover images.
- **Fast search & multi-filters**: Global search (`Ctrl/Cmd + K`), match highlighting, category/tag/collection/favorites filters, and 5 sorting modes.
- **Backup & restore**: Export your full cloud library to JSON (with optional embedded images), export uploaded images as a ZIP archive, and import JSON backups in Merge or Replace mode.

## Architecture

- `src/utils/env.ts` & `src/utils/supabase.ts`: Environment validation and `@supabase/supabase-js` client singleton.
- `src/repositories/`: Supabase PostgREST data-access layer (`bookmarkRepository.ts`, `collectionRepository.ts`, `tagRepository.ts`, `assetRepository.ts`).
- `src/services/`: Cloud-only business logic, Storage uploads/cleanup (`storageService.ts`, `assetService.ts`, `imageService.ts`), CRUD (`bookmarkService.ts`, `collectionService.ts`, `tagService.ts`), live connection state (`syncService.ts`), and JSON/ZIP backup (`importExportService.ts`).
- `src/hooks/useLibrary.tsx` & `src/hooks/useSyncStatus.ts`: Live in-memory state with Supabase Realtime subscriptions.
- `supabase/migrations/`: Idempotent PostgreSQL schema, Storage bucket, and Realtime SQL migrations.

## Supabase Setup

1. Create a project in [Supabase](https://supabase.com/).
2. Open the **SQL Editor** in your Supabase dashboard and run the migrations in order:
   - `supabase/migrations/001_initial_schema.sql` (creates `collections`, `assets`, `bookmarks`, `tags`, `bookmark_tags`, `workspace_settings`, indexes, triggers, and shared-workspace `anon` policies).
   - `supabase/migrations/002_storage_buckets.sql` (creates `bookmark-images`, `library-images`, `thumbnails`, `collection-covers` buckets with 12 MB limits, allowed image MIME types, and `anon` Storage policies).
   - `supabase/migrations/003_enable_realtime.sql` (adds all workspace tables to the `supabase_realtime` publication for live updates).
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

## Backup & Restore

Export a JSON backup (optionally embedding uploaded images) or a ZIP archive of uploaded images from **Settings → Backup & Restore**. JSON imports support **Merge** (skips duplicate URLs) and **Replace** modes, and restore embedded images directly into Supabase Storage.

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

- **"Not configured" pill in TopBar**: Verify `.env` exists at the project root with valid `VITE_SUPABASE_URL` and `VITE_SUPABASE_PUBLISHABLE_KEY` (and set them in Vercel/Netlify environment variables), then restart `npm run dev`.
- **401 / 403 / permission errors**: Ensure `001_initial_schema.sql`, `002_storage_buckets.sql`, and `003_enable_realtime.sql` were executed in the Supabase SQL Editor.
- **Image upload rejected**: Ensure the file is a valid JPG, PNG, WebP, or GIF (matching its actual file header bytes) and is 12 MB or smaller.
