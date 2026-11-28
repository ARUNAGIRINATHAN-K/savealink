-- Savealink Live Realtime Publication
-- Enables live cross-tab and multi-device updates via Supabase Realtime (postgres_changes)

DO $$
DECLARE
  tbl TEXT;
  tables TEXT[] := ARRAY[
    'collections',
    'bookmarks',
    'tags',
    'bookmark_tags',
    'assets',
    'workspace_settings'
  ];
BEGIN
  FOREACH tbl IN ARRAY tables LOOP
    IF NOT EXISTS (
      SELECT 1
      FROM pg_publication_tables
      WHERE pubname = 'supabase_realtime'
        AND schemaname = 'public'
        AND tablename = tbl
    ) THEN
      EXECUTE format('ALTER PUBLICATION supabase_realtime ADD TABLE public.%I', tbl);
    END IF;
  END LOOP;
END $$;

