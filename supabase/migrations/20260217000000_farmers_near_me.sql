-- Farmers Near Me: add location columns and distance query
-- Run in Supabase SQL Editor or via supabase db push

-- 1. Add location columns to farmers (nullable for existing rows)
ALTER TABLE public.farmers
  ADD COLUMN IF NOT EXISTS latitude NUMERIC,
  ADD COLUMN IF NOT EXISTS longitude NUMERIC,
  ADD COLUMN IF NOT EXISTS village TEXT,
  ADD COLUMN IF NOT EXISTS district TEXT;

-- 2. Haversine-based distance (km) and list farmers within radius, sorted by distance
-- Parameter order (radius_km, user_lat, user_lng) matches Supabase schema cache lookup.
CREATE OR REPLACE FUNCTION public.get_farmers_near_me(
  radius_km DOUBLE PRECISION DEFAULT 50,
  user_lat DOUBLE PRECISION DEFAULT NULL,
  user_lng DOUBLE PRECISION DEFAULT NULL
)
RETURNS TABLE (
  id UUID,
  full_name TEXT,
  farmer_display_id TEXT,
  village TEXT,
  district TEXT,
  address TEXT,
  contact_number TEXT,
  distance_km NUMERIC
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT
    f.id,
    f.full_name,
    f.farmer_display_id,
    f.village,
    f.district,
    f.address,
    f.contact_number,
    ROUND(
      (6371 * acos(
        LEAST(1, GREATEST(-1,
          cos(radians(user_lat)) * cos(radians(f.latitude::double precision))
          * cos(radians(f.longitude::double precision) - radians(user_lng))
          + sin(radians(user_lat)) * sin(radians(f.latitude::double precision))
        ))
      ))::numeric,
      2
    ) AS distance_km
  FROM public.farmers f
  WHERE f.latitude IS NOT NULL
    AND f.longitude IS NOT NULL
    AND user_lat IS NOT NULL
    AND user_lng IS NOT NULL
    AND (6371 * acos(
      LEAST(1, GREATEST(-1,
        cos(radians(user_lat)) * cos(radians(f.latitude::double precision))
        * cos(radians(f.longitude::double precision) - radians(user_lng))
        + sin(radians(user_lat)) * sin(radians(f.latitude::double precision))
      ))
    )) <= COALESCE(NULLIF(radius_km, 0), 50)
  ORDER BY distance_km ASC;
$$;

GRANT EXECUTE ON FUNCTION public.get_farmers_near_me(double precision, double precision, double precision) TO anon;
GRANT EXECUTE ON FUNCTION public.get_farmers_near_me(double precision, double precision, double precision) TO authenticated;
