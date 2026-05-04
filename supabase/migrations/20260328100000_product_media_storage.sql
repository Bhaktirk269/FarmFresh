-- Product images, videos, PDFs for listings (public read; farmers write only under {auth.uid()}/...).

INSERT INTO storage.buckets (id, name, public)
VALUES ('product-media', 'product-media', true)
ON CONFLICT (id) DO UPDATE SET public = EXCLUDED.public;

DROP POLICY IF EXISTS "product_media_public_read" ON storage.objects;
DROP POLICY IF EXISTS "product_media_insert_own_folder" ON storage.objects;
DROP POLICY IF EXISTS "product_media_update_own_folder" ON storage.objects;
DROP POLICY IF EXISTS "product_media_delete_own_folder" ON storage.objects;

CREATE POLICY "product_media_public_read"
  ON storage.objects FOR SELECT
  USING (bucket_id = 'product-media');

CREATE POLICY "product_media_insert_own_folder"
  ON storage.objects FOR INSERT TO authenticated
  WITH CHECK (
    bucket_id = 'product-media'
    AND split_part(name, '/', 1) = auth.uid()::text
  );

CREATE POLICY "product_media_update_own_folder"
  ON storage.objects FOR UPDATE TO authenticated
  USING (
    bucket_id = 'product-media'
    AND split_part(name, '/', 1) = auth.uid()::text
  )
  WITH CHECK (
    bucket_id = 'product-media'
    AND split_part(name, '/', 1) = auth.uid()::text
  );

CREATE POLICY "product_media_delete_own_folder"
  ON storage.objects FOR DELETE TO authenticated
  USING (
    bucket_id = 'product-media'
    AND split_part(name, '/', 1) = auth.uid()::text
  );
