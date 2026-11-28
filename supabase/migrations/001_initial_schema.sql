-- Savealink Initial Cloud Schema (Shared Workspace, No Auth)
-- Security Note: This schema intentionally omits authentication and user-scoped RLS.
-- Anyone with the project URL and publishable/anon key can read and modify data.
-- Future phases can add user_id columns and scope policies to auth.uid().

CREATE EXTENSION IF NOT EXISTS pgcrypto;
CREATE EXTENSION IF NOT EXISTS pg_trgm;

-- Reusable updated_at trigger function
CREATE OR REPLACE FUNCTION public.set_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- 1. Collections
CREATE TABLE IF NOT EXISTS public.collections (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL CHECK (char_length(trim(name)) > 0 AND char_length(name) <= 120),
  description TEXT NOT NULL DEFAULT '',
  color TEXT NOT NULL DEFAULT '#4F46E5',
  cover_image_path TEXT NOT NULL DEFAULT '',
  cover_image_url TEXT NOT NULL DEFAULT '',
  sort_order INTEGER NOT NULL DEFAULT 0,
  is_default BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_collections_sort_order ON public.collections (sort_order ASC, name ASC);
CREATE INDEX IF NOT EXISTS idx_collections_created_at ON public.collections (created_at DESC);

DROP TRIGGER IF EXISTS trg_collections_updated_at ON public.collections;
CREATE TRIGGER trg_collections_updated_at
  BEFORE UPDATE ON public.collections
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- 2. Assets (metadata for uploaded images, library images, bookmark images, collection covers, thumbnails)
CREATE TABLE IF NOT EXISTS public.assets (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  bookmark_id UUID NULL,
  collection_id UUID NULL REFERENCES public.collections(id) ON DELETE SET NULL,
  bucket TEXT NOT NULL,
  storage_path TEXT NOT NULL,
  thumbnail_bucket TEXT NULL,
  thumbnail_path TEXT NULL,
  original_file_name TEXT NOT NULL,
  mime_type TEXT NOT NULL,
  file_size BIGINT NOT NULL CHECK (file_size > 0 AND file_size <= 12582912),
  width INTEGER NULL,
  height INTEGER NULL,
  asset_type TEXT NOT NULL CHECK (asset_type IN ('bookmark-image', 'library-image', 'collection-cover', 'thumbnail')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_assets_bookmark_id ON public.assets (bookmark_id);
CREATE INDEX IF NOT EXISTS idx_assets_collection_id ON public.assets (collection_id);
CREATE INDEX IF NOT EXISTS idx_assets_asset_type ON public.assets (asset_type);
CREATE INDEX IF NOT EXISTS idx_assets_created_at ON public.assets (created_at DESC);

DROP TRIGGER IF EXISTS trg_assets_updated_at ON public.assets;
CREATE TRIGGER trg_assets_updated_at
  BEFORE UPDATE ON public.assets
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- 3. Bookmarks
CREATE TABLE IF NOT EXISTS public.bookmarks (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  title TEXT NOT NULL CHECK (char_length(trim(title)) > 0),
  url TEXT NOT NULL,
  normalized_url TEXT NOT NULL,
  domain TEXT NOT NULL DEFAULT '',
  description TEXT NOT NULL DEFAULT '',
  note TEXT NOT NULL DEFAULT '',
  image_url TEXT NOT NULL DEFAULT '',
  thumbnail_url TEXT NOT NULL DEFAULT '',
  favicon_url TEXT NOT NULL DEFAULT '',
  category TEXT NOT NULL DEFAULT 'website',
  kind TEXT NOT NULL DEFAULT 'link' CHECK (kind IN ('link', 'image')),
  collection_id UUID NULL REFERENCES public.collections(id) ON DELETE SET NULL,
  image_id UUID NULL REFERENCES public.assets(id) ON DELETE SET NULL,
  source_info TEXT NULL,
  is_favorite BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  deleted_at TIMESTAMPTZ NULL
);

-- Link assets.bookmark_id -> bookmarks.id now that bookmarks exists
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'fk_assets_bookmark'
  ) THEN
    ALTER TABLE public.assets
      ADD CONSTRAINT fk_assets_bookmark
      FOREIGN KEY (bookmark_id) REFERENCES public.bookmarks(id) ON DELETE SET NULL;
  END IF;
END $$;

CREATE INDEX IF NOT EXISTS idx_bookmarks_collection_id ON public.bookmarks (collection_id);
CREATE INDEX IF NOT EXISTS idx_bookmarks_deleted_at ON public.bookmarks (deleted_at);
CREATE INDEX IF NOT EXISTS idx_bookmarks_is_favorite ON public.bookmarks (is_favorite) WHERE deleted_at IS NULL;
CREATE INDEX IF NOT EXISTS idx_bookmarks_kind ON public.bookmarks (kind) WHERE deleted_at IS NULL;
CREATE INDEX IF NOT EXISTS idx_bookmarks_category ON public.bookmarks (category) WHERE deleted_at IS NULL;
CREATE INDEX IF NOT EXISTS idx_bookmarks_created_at ON public.bookmarks (created_at DESC);
CREATE INDEX IF NOT EXISTS idx_bookmarks_updated_at ON public.bookmarks (updated_at DESC);
CREATE INDEX IF NOT EXISTS idx_bookmarks_normalized_url ON public.bookmarks (normalized_url) WHERE deleted_at IS NULL;
CREATE INDEX IF NOT EXISTS idx_bookmarks_title_trgm ON public.bookmarks USING GIN (title gin_trgm_ops);
CREATE INDEX IF NOT EXISTS idx_bookmarks_url_trgm ON public.bookmarks USING GIN (url gin_trgm_ops);
CREATE INDEX IF NOT EXISTS idx_bookmarks_description_trgm ON public.bookmarks USING GIN (description gin_trgm_ops);
CREATE INDEX IF NOT EXISTS idx_bookmarks_note_trgm ON public.bookmarks USING GIN (note gin_trgm_ops);

DROP TRIGGER IF EXISTS trg_bookmarks_updated_at ON public.bookmarks;
CREATE TRIGGER trg_bookmarks_updated_at
  BEFORE UPDATE ON public.bookmarks
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- 4. Tags
CREATE TABLE IF NOT EXISTS public.tags (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL UNIQUE CHECK (char_length(trim(name)) > 0),
  color TEXT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_tags_name ON public.tags (name);

DROP TRIGGER IF EXISTS trg_tags_updated_at ON public.tags;
CREATE TRIGGER trg_tags_updated_at
  BEFORE UPDATE ON public.tags
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- 5. Bookmark Tags (Many-to-Many)
CREATE TABLE IF NOT EXISTS public.bookmark_tags (
  bookmark_id UUID NOT NULL REFERENCES public.bookmarks(id) ON DELETE CASCADE,
  tag_id UUID NOT NULL REFERENCES public.tags(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (bookmark_id, tag_id)
);

CREATE INDEX IF NOT EXISTS idx_bookmark_tags_tag_id ON public.bookmark_tags (tag_id);

-- 6. Workspace Settings (single shared workspace preferences)
CREATE TABLE IF NOT EXISTS public.workspace_settings (
  id TEXT PRIMARY KEY DEFAULT 'app-settings',
  default_view TEXT NOT NULL DEFAULT 'grid' CHECK (default_view IN ('grid', 'list')),
  default_sort TEXT NOT NULL DEFAULT 'newest' CHECK (default_sort IN ('newest', 'oldest', 'alpha-asc', 'alpha-desc', 'updated')),
  card_density TEXT NOT NULL DEFAULT 'comfortable' CHECK (card_density IN ('comfortable', 'compact')),
  sidebar_collapsed BOOLEAN NOT NULL DEFAULT FALSE,
  recent_searches JSONB NOT NULL DEFAULT '[]'::jsonb,
  onboarding_dismissed BOOLEAN NOT NULL DEFAULT FALSE,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

DROP TRIGGER IF EXISTS trg_workspace_settings_updated_at ON public.workspace_settings;
CREATE TRIGGER trg_workspace_settings_updated_at
  BEFORE UPDATE ON public.workspace_settings
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- Minimal permissive RLS policies for the single shared workspace (no auth)
ALTER TABLE public.collections ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.assets ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.bookmarks ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.tags ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.bookmark_tags ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.workspace_settings ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "shared_workspace_collections" ON public.collections;
CREATE POLICY "shared_workspace_collections" ON public.collections
  FOR ALL TO anon, authenticated USING (TRUE) WITH CHECK (TRUE);

DROP POLICY IF EXISTS "shared_workspace_assets" ON public.assets;
CREATE POLICY "shared_workspace_assets" ON public.assets
  FOR ALL TO anon, authenticated USING (TRUE) WITH CHECK (TRUE);

DROP POLICY IF EXISTS "shared_workspace_bookmarks" ON public.bookmarks;
CREATE POLICY "shared_workspace_bookmarks" ON public.bookmarks
  FOR ALL TO anon, authenticated USING (TRUE) WITH CHECK (TRUE);

DROP POLICY IF EXISTS "shared_workspace_tags" ON public.tags;
CREATE POLICY "shared_workspace_tags" ON public.tags
  FOR ALL TO anon, authenticated USING (TRUE) WITH CHECK (TRUE);

DROP POLICY IF EXISTS "shared_workspace_bookmark_tags" ON public.bookmark_tags;
CREATE POLICY "shared_workspace_bookmark_tags" ON public.bookmark_tags
  FOR ALL TO anon, authenticated USING (TRUE) WITH CHECK (TRUE);

DROP POLICY IF EXISTS "shared_workspace_settings" ON public.workspace_settings;
CREATE POLICY "shared_workspace_settings" ON public.workspace_settings
  FOR ALL TO anon, authenticated USING (TRUE) WITH CHECK (TRUE);

GRANT USAGE ON SCHEMA public TO anon, authenticated;
GRANT ALL ON ALL TABLES IN SCHEMA public TO anon, authenticated;
GRANT ALL ON ALL SEQUENCES IN SCHEMA public TO anon, authenticated;

