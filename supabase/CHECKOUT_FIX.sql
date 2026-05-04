-- =============================================================================
-- CHECKOUT FIX: Run this in Supabase Dashboard → SQL Editor → New query
-- Fixes: "Could not find the table 'public.orders' in the schema cache"
-- Requires: products and farmers tables must already exist
-- =============================================================================

CREATE OR REPLACE FUNCTION public.update_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TABLE IF NOT EXISTS public.orders (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  consumer_id UUID REFERENCES auth.users(id) ON DELETE CASCADE NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'confirmed', 'shipped', 'delivered', 'cancelled')),
  delivery_address TEXT NOT NULL,
  delivery_city TEXT NOT NULL,
  delivery_state TEXT NOT NULL,
  delivery_pincode TEXT NOT NULL,
  total_amount DECIMAL(10,2) NOT NULL,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.order_items (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id UUID REFERENCES public.orders(id) ON DELETE CASCADE NOT NULL,
  product_id UUID REFERENCES public.products(id) ON DELETE CASCADE NOT NULL,
  farmer_id UUID REFERENCES public.farmers(id) ON DELETE CASCADE NOT NULL,
  quantity INTEGER NOT NULL CHECK (quantity >= 1),
  unit_price DECIMAL(10,2) NOT NULL,
  product_name TEXT NOT NULL,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

DROP TRIGGER IF EXISTS update_orders_updated_at ON public.orders;
CREATE TRIGGER update_orders_updated_at
  BEFORE UPDATE ON public.orders
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at();

ALTER TABLE public.orders ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.order_items ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Consumers can view own orders" ON public.orders;
CREATE POLICY "Consumers can view own orders" ON public.orders FOR SELECT USING (auth.uid() = consumer_id);

DROP POLICY IF EXISTS "Consumers can insert own orders" ON public.orders;
CREATE POLICY "Consumers can insert own orders" ON public.orders FOR INSERT WITH CHECK (auth.uid() = consumer_id);

DROP POLICY IF EXISTS "Consumers can update own orders" ON public.orders;
CREATE POLICY "Consumers can update own orders" ON public.orders FOR UPDATE USING (auth.uid() = consumer_id);

-- Helper to avoid RLS recursion (orders <-> order_items loop)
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

DROP POLICY IF EXISTS "Farmers can view orders for their products" ON public.orders;
CREATE POLICY "Farmers can view orders for their products" ON public.orders
  FOR SELECT USING (public.is_farmer_for_order(id));

DROP POLICY IF EXISTS "Users can view own order items" ON public.order_items;
CREATE POLICY "Users can view own order items" ON public.order_items
  FOR SELECT USING (
    EXISTS (SELECT 1 FROM public.orders o WHERE o.id = order_items.order_id AND o.consumer_id = auth.uid())
    OR
    EXISTS (SELECT 1 FROM public.farmers f WHERE f.id = order_items.farmer_id AND f.user_id = auth.uid())
  );

DROP POLICY IF EXISTS "Consumers can insert order items for own order" ON public.order_items;
CREATE POLICY "Consumers can insert order items for own order" ON public.order_items
  FOR INSERT WITH CHECK (
    EXISTS (SELECT 1 FROM public.orders o WHERE o.id = order_items.order_id AND o.consumer_id = auth.uid())
  );
