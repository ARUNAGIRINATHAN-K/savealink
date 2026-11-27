# AGENT.md

Guidance for coding agents working in the **savealink** repository.

## 1. Project Overview

**savealink** is a zero-login, local-first personal bookmark and visual library SPA built with React, TypeScript, Vite, Tailwind CSS, and Dexie.js (IndexedDB). All user data (bookmarks, collections, tags, uploaded image Blobs, and settings) is persisted locally in the browser database `savealink_db`.

- **Core stack**: React 19, TypeScript (`~7.0`), Vite 8, Tailwind CSS v4 (`@tailwindcss/vite`), React Router v7 (`BrowserRouter`), Dexie 4, Lucide React, Motion, JSZip.
- **Note on unused template packages**: `package.json` includes `@google/genai`, `express`, `dotenv`, and `metadata.json` (`MAJOR_CAPABILITY_SERVER_SIDE_GEMINI_API`), while `.env.example` lists `GEMINI_API_KEY` and `APP_URL`. There is currently no `server.ts` or active AI/backend integration; extension contracts live in `src/services/aiExtensionPoints.ts`.
- **Directory structure**:
  - `src/pages/`: Route views (`Dashboard`, `AllSaved`, `Links`, `Images`, `Collections`, `Favorites`, `RecentlyAdded`, `Trash`, `Settings`).
  - `src/components/`: UI modules split into `bookmarks/`, `common/`, `layout/` (`AppShell`, `Sidebar`, `TopBar`), `modals/`, and `search/`.
  - `src/database/`: Dexie schema (`db.ts`) and starter seed/settings initialization (`migrations.ts`).
  - `src/services/`: Business logic and persistence (`bookmarkService.ts`, `imageService.ts`, `importExportService.ts`, `metadataService.ts`, `aiExtensionPoints.ts`).
  - `src/hooks/`: React context providers and hooks (`useLibrary.tsx`, `useToast.tsx`, `useTheme.ts`).
  - `src/utils/`: Pure helpers (`url.ts`, `search.ts`, `validation.ts`, `format.ts`) and `node:test` unit tests (`*.test.ts`).
  - `src/types/`: Shared TypeScript domain interfaces and union types (`index.ts`).
  - `src/assets/images/`: Seeded image assets copied into `dist/src/assets` during production builds by a custom plugin in `vite.config.ts`.

## 2. Build & Test Commands

> TODO: Both `bun.lock` and `README.md` (`npm install`) exist in the repo; confirm which package manager is canonical for CI/local use.

- **Install dependencies**:
  ```bash
  npm install
  ```
- **Run development server** (listens on `http://0.0.0.0:3000`; HMR is disabled when `DISABLE_HMR=true`):
  ```bash
  npm run dev
  ```
- **Type-check / lint** (runs `tsc --noEmit`; no ESLint or Prettier config exists in `package.json`):
  ```bash
  npm run lint
  ```
- **Production build & preview**:
  ```bash
  npm run build
  npm run preview
  ```
- **Clean build artifacts**:
  ```bash
  npm run clean
  ```
- **Run unit tests** (uses Node's built-in `node:test` runner via `tsx`; there is no `"test"` script in `package.json` yet):
  ```bash
  npx --yes tsx --test src/utils/url.test.ts src/utils/search.test.ts src/utils/validation.test.ts
  ```
  > TODO: Add a `"test"` script to `package.json` if you want `npm test` to run all `src/**/*.test.ts` files automatically.

## 3. Code Style & Conventions

- **TypeScript**:
  - Strict, explicit types in `src/types/index.ts`; prefer string literal unions (`ContentCategory`, `ItemKind`, `ViewMode`, `SortOption`, `CardDensity`) and interfaces over untyped objects.
  - Use extensionless relative imports in `.ts`/`.tsx` files (`import { ... } from './url'`), or the `@/*` path alias configured in `tsconfig.json` / `vite.config.ts`.
  - Use `node:test` and `node:assert/strict` for pure-logic unit tests (`*.test.ts`), keeping DOM/IndexedDB logic decoupled from `src/utils/`.
- **React & State**:
  - Functional components and hooks; keep IndexedDB mutations in `src/services/*` and state synchronization in `src/hooks/useLibrary.tsx` (using `useRef` alongside state when sequential updates like `updateSettings` must not drop patches).
  - Global modal triggers, search query, and item actions flow through `AppActionsContext` (`useAppActions()`) inside `src/components/layout/AppShell.tsx`.
  - Wrap async/DB operations in `try/catch` and surface user feedback via `useToast()`.
- **Styling & UI**:
  - Tailwind CSS v4 (`@import "tailwindcss";` in `src/index.css`) with a light-first minimalist palette (`#FAFAFA` canvas, crisp white `rounded-2xl` cards, Indigo-600 primary actions, hairline borders).
  - Light mode is the sole default appearance (`useThemeSync` enforces removing `.dark`); do not re-enable dark-mode toggles unless explicitly requested.
  - Display font `Plus Jakarta Sans`, body `DM Sans`, and `JetBrains Mono` with `.tabular-nums` for counts/dates (`index.html`, `src/index.css`).
  - Native accessible controls (`<button>`, `<a href>`, `<select>`, `<label>`, `aria-label`, `aria-expanded`, `role="dialog"`); avoid static metadata pills or clickable `<div>` elements.
- **Naming**:
  - `PascalCase.tsx` for React components and pages; `camelCase.ts` for services, hooks, and utilities; `*.test.ts` colocated alongside tested pure modules.

## 4. Boundaries & Rules

### Always Do
- Run unit tests (`npx --yes tsx --test ...`), `npm run lint` (`tsc --noEmit`), and `npm run build` after code edits.
- Validate and sanitize external URLs (`validateAndNormalizeUrl`, `isSafeHttpUrl`), uploaded image files (`validateImageFile`, max 12 MB), and imported JSON backups (`validateImportPayload`) before storing or rendering.
- Keep all persistence local in IndexedDB (`savealink_db`) with zero login or registration walls.
- Preserve the `copy-unbundled-src-assets` plugin in `vite.config.ts` so `/src/assets/...` seed images continue resolving in `dist/`.

### Ask Before Doing
- Installing, upgrading, or removing npm dependencies in `package.json`.
- Adding backend routes (`server.ts`), remote API calls, cloud sync, or `@google/genai` AI integrations (implementing `src/services/aiExtensionPoints.ts`).
- Changing the IndexedDB schema version or store indexes in `src/database/db.ts`.
- Adding ESLint/Prettier or changing TypeScript compiler strictness in `tsconfig.json`.

### Never Do
- Never commit `.env*` secrets or expose API keys in client-side code.
- Never alter existing `db.version(1)` store definitions in `src/database/db.ts` or break `initializeDatabase()` seed idempotency in `src/database/migrations.ts` without a proper Dexie version upgrade.
- Never bypass URL sanitization (`javascript:`/`data:` HTML XSS checks) or execute saved page HTML/scripts.
- Never add authentication gates, login screens, or `window.alert` / `window.open` popups that break iframe embedding.
