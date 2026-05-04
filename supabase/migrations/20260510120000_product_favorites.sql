-- Buyer wishlist / favourites: one row per (user, product).

CREATE TABLE IF NOT EXISTS public.product_favorites (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  product_id UUID NOT NULL REFERENCES public.products(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (user_id, product_id)
);76

CREATE INDEX IF NOT EXISTS product_favorites_user_created_idx
  ON public.product_favorites (user_id, created_at DESC);

ALTER TABLE public.product_favorites ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Users read own favorites" ON public.product_favorites;
CREATE POLICY "Users read own favorites"
  ON public.product_favorites
  FOR SELECT
  USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "Users insert own favorites" ON public.product_favorites;
CREATE POLICY "Users insert own favorites"
  ON public.product_favorites
  FOR INSERT
  WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "Users delete own favorites" ON public.product_favorites;
CREATE POLICY "Users delete own favorites"
  ON public.product_favorites
  FOR DELETE
  USING (auth.uid() = user_id);
