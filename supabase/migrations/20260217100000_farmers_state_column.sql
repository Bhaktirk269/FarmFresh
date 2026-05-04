-- Add state column to farmers (from registration) for filtering by location e.g. Karnataka
ALTER TABLE public.farmers
  ADD COLUMN IF NOT EXISTS state TEXT;
