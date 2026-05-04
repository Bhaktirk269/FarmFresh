-- =============================================================================
-- Run this in Supabase Dashboard → SQL Editor → New query → Paste & Run
-- (No Supabase CLI needed.)
-- =============================================================================

-- 1. Allow validity_days 1-365 so product insert never fails
ALTER TABLE public.products DROP CONSTRAINT IF EXISTS products_validity_days_check;
ALTER TABLE public.products ADD CONSTRAINT products_validity_days_check
  CHECK (validity_days >= 1 AND validity_days <= 365);

-- 1b. Allow category values used by app: cereals + wheat, rice, maize, other (fixes products_category_check violation)
ALTER TABLE public.products DROP CONSTRAINT IF EXISTS products_category_check;
ALTER TABLE public.products ADD CONSTRAINT products_category_check
  CHECK (category IN ('cereals', 'wheat', 'rice', 'maize', 'other'));

-- 2. Allow app to save seller role when they register (user_roles insert/update)
DROP POLICY IF EXISTS "Users can insert own role" ON public.user_roles;
CREATE POLICY "Users can insert own role" ON public.user_roles
  FOR INSERT WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "Users can update own role" ON public.user_roles;
CREATE POLICY "Users can update own role" ON public.user_roles
  FOR UPDATE USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

-- 3. Create product RPC (fixes "Could not find the function create_product_for_farmer in the schema cache")
-- Run this if farmer product creation fails with that error.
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

-- 5. Add-to-cart RPC (fixes "Could not update cart. Please try again.")
-- Run this if adding products to cart fails. The app uses this instead of client SELECT on cart_items.
CREATE OR REPLACE FUNCTION public.add_to_cart(p_product_id uuid, p_quantity int DEFAULT 1)
RETURNS int
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = public
AS $$
DECLARE
  new_qty int;
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Not authenticated';
  END IF;
  INSERT INTO public.cart_items (user_id, product_id, quantity)
  VALUES (auth.uid(), p_product_id, GREATEST(1, p_quantity))
  ON CONFLICT (user_id, product_id)
  DO UPDATE SET quantity = cart_items.quantity + GREATEST(1, p_quantity)
  RETURNING quantity INTO new_qty;
  RETURN new_qty;
END;
$$;
GRANT EXECUTE ON FUNCTION public.add_to_cart(uuid, int) TO authenticated;
GRANT EXECUTE ON FUNCTION public.add_to_cart(uuid, int) TO service_role;

-- 5b. Remove-from-cart RPC (for delete button)
CREATE OR REPLACE FUNCTION public.remove_from_cart(p_product_id uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = public
AS $$
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Not authenticated'; END IF;
  DELETE FROM public.cart_items WHERE user_id = auth.uid() AND product_id = p_product_id;
END;
$$;
GRANT EXECUTE ON FUNCTION public.remove_from_cart(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.remove_from_cart(uuid) TO service_role;

-- 6. (Optional) Enable Realtime for live product list and order updates
-- Run only if your project has Realtime enabled and tables exist. Skip if you get "already in publication".
-- ALTER PUBLICATION supabase_realtime ADD TABLE public.products;
-- ALTER PUBLICATION supabase_realtime ADD TABLE public.orders;
