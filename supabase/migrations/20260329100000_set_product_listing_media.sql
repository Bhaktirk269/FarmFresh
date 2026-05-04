-- Secure update of product image_url + features after storage upload (avoids subtle client RLS/UPDATE issues).

CREATE OR REPLACE FUNCTION public.set_product_listing_media(
  p_product_id UUID,
  p_image_url TEXT,
  p_features TEXT[]
)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Not authenticated';
  END IF;

  IF NOT EXISTS (
    SELECT 1
    FROM public.products p
    INNER JOIN public.farmers f ON f.id = p.farmer_id
    WHERE p.id = p_product_id AND f.user_id = auth.uid()
  ) THEN
    RAISE EXCEPTION 'Permission denied';
  END IF;

  UPDATE public.products
  SET
    image_url = NULLIF(trim(p_image_url), ''),
    features = p_features
  WHERE id = p_product_id;
END;
$$;

GRANT EXECUTE ON FUNCTION public.set_product_listing_media(UUID, TEXT, TEXT[]) TO authenticated;
GRANT EXECUTE ON FUNCTION public.set_product_listing_media(UUID, TEXT, TEXT[]) TO service_role;
