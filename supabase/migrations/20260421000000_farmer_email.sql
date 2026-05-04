-- Store farmer email for notifications/emails (independent of auth provider used).
ALTER TABLE public.farmers
  ADD COLUMN IF NOT EXISTS email TEXT;

COMMENT ON COLUMN public.farmers.email IS 'Farmer contact email used for order confirmations and notifications.';

