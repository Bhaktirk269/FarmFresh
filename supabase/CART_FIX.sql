-- =============================================================================
-- CART & CHECKOUT FIX: Run this in Supabase Dashboard → SQL Editor → New query
-- Make sure you select the SAME project your app uses (check .env VITE_SUPABASE_URL)
-- Fixes: cart, delete button, and "Could not find table 'public.orders'" on checkout
-- =============================================================================

-- 1. Ensure cart_items table and RLS exist (skip if you get "already exists" errors)
CREATE TABLE IF NOT EXISTS public.cart_items (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID REFERENCES auth.users(id) ON DELETE CASCADE NOT NULL,
  product_id UUID REFERENCES public.products(id) ON DELETE CASCADE NOT NULL,
  quantity INTEGER NOT NULL DEFAULT 1 CHECK (quantity >= 1),
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  UNIQUE (user_id, product_id)
);

ALTER TABLE public.cart_items ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Users can select own cart" ON public.cart_items;
CREATE POLICY "Users can select own cart" ON public.cart_items FOR SELECT USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "Users can insert own cart" ON public.cart_items;
CREATE POLICY "Users can insert own cart" ON public.cart_items FOR INSERT WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "Users can update own cart" ON public.cart_items;
CREATE POLICY "Users can update own cart" ON public.cart_items FOR UPDATE USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "Users can delete own cart" ON public.cart_items;
CREATE POLICY "Users can delete own cart" ON public.cart_items FOR DELETE USING (auth.uid() = user_id);

-- 2. Create add_to_cart function (this is what the app calls)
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

-- 3. Create remove_from_cart function (for delete button)
CREATE OR REPLACE FUNCTION public.remove_from_cart(p_product_id uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = public
AS $$
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Not authenticated';
  END IF;
  DELETE FROM public.cart_items
  WHERE user_id = auth.uid() AND product_id = p_product_id;
END;
$$;

GRANT EXECUTE ON FUNCTION public.remove_from_cart(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.remove_from_cart(uuid) TO service_role;

-- =============================================================================
-- 4. ORDERS & ORDER_ITEMS (required for checkout - fixes "table 'public.orders' not found")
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

DROP POLICY IF EXISTS "Farmers can view orders for their products" ON public.orders;
CREATE POLICY "Farmers can view orders for their products" ON public.orders
  FOR SELECT USING (
    EXISTS (
      SELECT 1 FROM public.order_items oi
      JOIN public.farmers f ON f.id = oi.farmer_id AND f.user_id = auth.uid()
      WHERE oi.order_id = orders.id
    )
  );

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
