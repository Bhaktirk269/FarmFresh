# Farmers Near Me – Database Setup

If you see **"Could not find the function public.get_farmers_near_me(...) in the schema cache"**, the database function and columns are not created yet. Do this once per Supabase project:

## Steps

1. Open your **Supabase Dashboard** → your project.
2. Go to **SQL Editor**.
3. Open the file `supabase/migrations/20260217000000_farmers_near_me.sql` in this repo.
4. **Copy its entire contents** and paste into the SQL Editor.
5. Click **Run** (or press Ctrl+Enter).

You should see success. After that, the "Farmers Near Me" page will work (it calls the function with `user_lat`, `user_lng`, `radius_km`).

## What it does

- Adds to `farmers`: `latitude`, `longitude`, `village`, `district` (all optional).
- Creates the function `get_farmers_near_me(user_lat, user_lng, radius_km)` that returns farmers within the given radius, sorted by distance.

No PostGIS is required; the migration uses plain PostgreSQL (Haversine formula).
