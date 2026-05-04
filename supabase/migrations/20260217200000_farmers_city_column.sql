-- Add city column to farmers (e.g. Bangalore, Mysore) for filtering by selected city
ALTER TABLE public.farmers
  ADD COLUMN IF NOT EXISTS city TEXT;
