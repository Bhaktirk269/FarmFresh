-- Track advance payment on orders; farmers confirm pending orders after verifying payment → buyers see status "confirmed".

ALTER TABLE public.orders
  ADD COLUMN IF NOT EXISTS advance_paid BOOLEAN NOT NULL DEFAULT false;

COMMENT ON COLUMN public.orders.advance_paid IS 'True when buyer paid advance/half fee via checkout; farmer should confirm after verifying.';

-- Farmers may not have direct UPDATE on orders (RLS). Use SECURITY DEFINER RPC to set status to confirmed.
CREATE OR REPLACE FUNCTION public.farmer_confirm_order(p_order_id UUID)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  my_farmer_ids UUID[];
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Not authenticated';
  END IF;

  SELECT array_agg(id) INTO my_farmer_ids
  FROM public.farmers
  WHERE user_id = auth.uid();

  IF my_farmer_ids IS NULL OR array_length(my_farmer_ids, 1) = 0 THEN
    RAISE EXCEPTION 'Permission denied';
  END IF;

  IF NOT EXISTS (
    SELECT 1
    FROM public.order_items oi
    WHERE oi.order_id = p_order_id
      AND oi.farmer_id = ANY(my_farmer_ids)
  ) THEN
    RAISE EXCEPTION 'Permission denied';
  END IF;

  IF EXISTS (
    SELECT 1
    FROM public.order_items oi
    WHERE oi.order_id = p_order_id
      AND NOT (oi.farmer_id = ANY(my_farmer_ids))
  ) THEN
    RAISE EXCEPTION 'Order contains products from other farmers; cannot confirm globally.';
  END IF;

  UPDATE public.orders
  SET status = 'confirmed'
  WHERE id = p_order_id AND status = 'pending';
END;
$$;

GRANT EXECUTE ON FUNCTION public.farmer_confirm_order(UUID) TO authenticated;
GRANT EXECUTE ON FUNCTION public.farmer_confirm_order(UUID) TO service_role;
