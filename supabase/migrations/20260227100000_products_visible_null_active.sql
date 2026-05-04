-- Allow buyers to see products where is_active is true OR null (treat null as active)
DROP POLICY IF EXISTS "Anyone can view active products" ON public.products;
CREATE POLICY "Anyone can view active products" ON public.products
  FOR SELECT USING ((is_active = true) OR (is_active IS NULL));
