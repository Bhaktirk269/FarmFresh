-- Required for PostgREST upsert (ON CONFLICT user_id). Run after 20260502115900 if duplicates exist.
-- Safe if constraint already exists from 20260211100000.
CREATE UNIQUE INDEX IF NOT EXISTS farmers_user_id_unique_idx ON public.farmers (user_id);
