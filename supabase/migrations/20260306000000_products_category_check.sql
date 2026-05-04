-- Allow category values used by the app: cereals + cereal product types (wheat, rice, maize, other)
-- Fixes: new row for relation "products" violates check constraint "products_category_check"
ALTER TABLE public.products DROP CONSTRAINT IF EXISTS products_category_check;

-- Remote DBs may have legacy categories; normalize before CHECK (ADD CONSTRAINT fails if any row violates it)
UPDATE public.products
SET category = trim(lower(category))
WHERE category IS NOT NULL;

UPDATE public.products
SET category = 'other'
WHERE category IS NOT NULL
  AND category NOT IN ('cereals', 'wheat', 'rice', 'maize', 'other');

ALTER TABLE public.products ADD CONSTRAINT products_category_check
  CHECK (category IN ('cereals', 'wheat', 'rice', 'maize', 'other'));
