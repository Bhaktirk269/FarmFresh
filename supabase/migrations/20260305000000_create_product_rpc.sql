-- RPC to create a product for the current user's farmer profile.
-- Bypasses RLS so product creation works when the client's JWT causes RLS to block direct INSERT.
-- Security: only allows insert when farmer.user_id = auth.uid().

CREATE OR REPLACE FUNCTION public.create_product_for_farmer(
  p_farmer_id UUID,
  p_name TEXT,
  p_category TEXT,
  p_description TEXT DEFAULT NULL,
  p_price NUMERIC DEFAULT 0,
  p_quantity TEXT DEFAULT '0',
  p_unit TEXT DEFAULT 'kg',
  p_is_negotiable BOOLEAN DEFAULT false,
  p_validity_days INTEGER DEFAULT 1,
  p_expires_at TIMESTAMPTZ DEFAULT NULL,
  p_is_active BOOLEAN DEFAULT true,
  p_features TEXT[] DEFAULT NULL,
  p_grade TEXT DEFAULT NULL,
  p_moisture_content NUMERIC DEFAULT NULL,
  p_purity NUMERIC DEFAULT NULL,
  p_origin TEXT DEFAULT NULL,
  p_harvest_date DATE DEFAULT NULL
)
RETURNS UUID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_farmer_user_id UUID;
  v_product_id UUID;
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Not authenticated';
  END IF;

  SELECT user_id INTO v_farmer_user_id FROM public.farmers WHERE id = p_farmer_id;
  IF v_farmer_user_id IS NULL THEN
    RAISE EXCEPTION 'Farmer not found';
  END IF;
  IF v_farmer_user_id != auth.uid() THEN
    RAISE EXCEPTION 'Permission denied: this farmer profile is not yours';
  END IF;

  IF p_expires_at IS NULL THEN
    RAISE EXCEPTION 'expires_at is required';
  END IF;

  INSERT INTO public.products (
    farmer_id, name, category, description, price, quantity, unit,
    is_negotiable, validity_days, expires_at, is_active, features,
    grade, moisture_content, purity, origin, harvest_date
  ) VALUES (
    p_farmer_id, p_name, p_category, p_description, p_price, p_quantity, p_unit,
    p_is_negotiable, p_validity_days, p_expires_at, p_is_active, p_features,
    p_grade, p_moisture_content, p_purity, p_origin, p_harvest_date
  )
  RETURNING id INTO v_product_id;

  RETURN v_product_id;
END;
$$;

GRANT EXECUTE ON FUNCTION public.create_product_for_farmer(
  UUID, TEXT, TEXT, TEXT, NUMERIC, TEXT, TEXT, BOOLEAN, INTEGER, TIMESTAMPTZ,
  BOOLEAN, TEXT[], TEXT, NUMERIC, NUMERIC, TEXT, DATE
) TO authenticated;
GRANT EXECUTE ON FUNCTION public.create_product_for_farmer(
  UUID, TEXT, TEXT, TEXT, NUMERIC, TEXT, TEXT, BOOLEAN, INTEGER, TIMESTAMPTZ,
  BOOLEAN, TEXT[], TEXT, NUMERIC, NUMERIC, TEXT, DATE
) TO service_role;
