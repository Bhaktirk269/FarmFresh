-- Add-to-cart RPC: avoids client SELECT on cart_items (fixes "Could not update cart" when RLS or API blocks select)
-- Run this in Supabase SQL Editor if you don't use migrations.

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

COMMENT ON FUNCTION public.add_to_cart(uuid, int) IS 'Add or increment product in current user cart. Returns new quantity.';

GRANT EXECUTE ON FUNCTION public.add_to_cart(uuid, int) TO authenticated;
GRANT EXECUTE ON FUNCTION public.add_to_cart(uuid, int) TO service_role;
