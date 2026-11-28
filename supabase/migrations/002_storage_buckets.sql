-- Savealink Supabase Storage Buckets & Shared-Workspace Policies
-- Buckets: bookmark-images, library-images, thumbnails, collection-covers
-- Max file size: 12 MB (12582912 bytes)
-- Allowed MIME types: image/jpeg, image/png, image/webp, image/gif

INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES
  ('bookmark-images', 'bookmark-images', TRUE, 12582912, ARRAY['image/jpeg', 'image/png', 'image/webp', 'image/gif']),
  ('library-images', 'library-images', TRUE, 12582912, ARRAY['image/jpeg', 'image/png', 'image/webp', 'image/gif']),
  ('thumbnails', 'thumbnails', TRUE, 12582912, ARRAY['image/jpeg', 'image/png', 'image/webp', 'image/gif']),
  ('collection-covers', 'collection-covers', TRUE, 12582912, ARRAY['image/jpeg', 'image/png', 'image/webp', 'image/gif'])
ON CONFLICT (id) DO UPDATE SET
  public = EXCLUDED.public,
  file_size_limit = EXCLUDED.file_size_limit,
  allowed_mime_types = EXCLUDED.allowed_mime_types;

-- Permissive shared-workspace Storage policies (no auth)
DROP POLICY IF EXISTS "savealink_storage_select" ON storage.objects;
CREATE POLICY "savealink_storage_select" ON storage.objects
  FOR SELECT TO anon, authenticated
  USING (bucket_id IN ('bookmark-images', 'library-images', 'thumbnails', 'collection-covers'));

DROP POLICY IF EXISTS "savealink_storage_insert" ON storage.objects;
CREATE POLICY "savealink_storage_insert" ON storage.objects
  FOR INSERT TO anon, authenticated
  WITH CHECK (bucket_id IN ('bookmark-images', 'library-images', 'thumbnails', 'collection-covers'));

DROP POLICY IF EXISTS "savealink_storage_update" ON storage.objects;
CREATE POLICY "savealink_storage_update" ON storage.objects
  FOR UPDATE TO anon, authenticated
  USING (bucket_id IN ('bookmark-images', 'library-images', 'thumbnails', 'collection-covers'))
  WITH CHECK (bucket_id IN ('bookmark-images', 'library-images', 'thumbnails', 'collection-covers'));

DROP POLICY IF EXISTS "savealink_storage_delete" ON storage.objects;
CREATE POLICY "savealink_storage_delete" ON storage.objects
  FOR DELETE TO anon, authenticated
  USING (bucket_id IN ('bookmark-images', 'library-images', 'thumbnails', 'collection-covers'));

