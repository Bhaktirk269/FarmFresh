-- Run once in Supabase Dashboard → SQL Editor
-- Fixes: "Failed to save payment details" when farmer saves Bank & Payment

ALTER TABLE public.farmers ADD COLUMN IF NOT EXISTS upi_id TEXT;
ALTER TABLE public.farmers ADD COLUMN IF NOT EXISTS upi_qr_url TEXT;
ALTER TABLE public.farmers ADD COLUMN IF NOT EXISTS bank_holder_name TEXT;
ALTER TABLE public.farmers ADD COLUMN IF NOT EXISTS bank_account_number TEXT;
ALTER TABLE public.farmers ADD COLUMN IF NOT EXISTS bank_ifsc TEXT;
