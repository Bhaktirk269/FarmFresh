-- =============================================================================
-- ORDERS RLS FIX: Run this in Supabase Dashboard → SQL Editor → New query
-- Fixes: "infinite recursion detected in policy for relation 'orders'"
-- The Farmers policy referenced order_items, which referenced orders → recursion.
-- We use a SECURITY DEFINER function to break the cycle.
-- =============================================================================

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

-- 3. Recreate Farmers policy using the function (no direct reference to order_items)
CREATE POLICY "Farmers can view orders for their products" ON public.orders
  FOR SELECT USING (public.is_farmer_for_order(id));
