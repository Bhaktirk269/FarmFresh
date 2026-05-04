-- Fixes: "infinite recursion detected in policy for relation 'orders'"
-- The "Farmers can view orders for their products" policy queries order_items.
-- order_items policies query orders → infinite loop.
-- Solution: SECURITY DEFINER function bypasses RLS when reading order_items.

-- 1. Drop the problematic policy
DROP POLICY IF EXISTS "Farmers can view orders for their products" ON public.orders;

-- 2. Create helper function (runs as owner, bypasses RLS - no recursion)
CREATE OR REPLACE FUNCTION public.is_farmer_for_order(p_order_id uuid)
RETURNS boolean
LANGUAGE sql
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.order_items oi
    JOIN public.farmers f ON f.id = oi.farmer_id AND f.user_id = auth.uid()
    WHERE oi.order_id = p_order_id
  );
$$;

-- 3. Recreate Farmers policy using the function (no direct reference to order_items/orders)
CREATE POLICY "Farmers can view orders for their products" ON public.orders
  FOR SELECT USING (public.is_farmer_for_order(id));
