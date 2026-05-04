-- Public bucket for farmer UPI QR images (buyers load via public URL on product pages).
-- Farmers may only upload/update/delete objects under: {auth.uid()}/...

INSERT INTO storage.buckets (id, name, public)
VALUES ('farmer-qr', 'farmer-qr', true)
ON CONFLICT (id) DO UPDATE SET public = EXCLUDED.public;

DROP POLICY IF EXISTS "farmer_qr_public_read" ON storage.objects;
DROP POLICY IF EXISTS "farmer_qr_insert_own_folder" ON storage.objects;
DROP POLICY IF EXISTS "farmer_qr_update_own_folder" ON storage.objects;
DROP POLICY IF EXISTS "farmer_qr_delete_own_folder" ON storage.objects;

CREATE POLICY "farmer_qr_public_read"
  ON storage.objects FOR SELECT
  USING (bucket_id = 'farmer-qr');

CREATE POLICY "farmer_qr_insert_own_folder"
  ON storage.objects FOR INSERT TO authenticated
  WITH CHECK (
    bucket_id = 'farmer-qr'
    AND split_part(name, '/', 1) = auth.uid()::text
  );

CREATE POLICY "farmer_qr_update_own_folder"
  ON storage.objects FOR UPDATE TO authenticated
  USING (
    bucket_id = 'farmer-qr'
    AND split_part(name, '/', 1) = auth.uid()::text
  )
  WITH CHECK (
    bucket_id = 'farmer-qr'
    AND split_part(name, '/', 1) = auth.uid()::text
  );

CREATE POLICY "farmer_qr_delete_own_folder"
  ON storage.objects FOR DELETE TO authenticated
  USING (
    bucket_id = 'farmer-qr'
    AND split_part(name, '/', 1) = auth.uid()::text
  );
