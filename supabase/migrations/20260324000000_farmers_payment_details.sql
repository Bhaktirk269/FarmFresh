-- Add bank details and UPI QR for direct payment to farmer (Amazon-style)
-- Buyers see these on product pages to pay the farmer directly

ALTER TABLE public.farmers ADD COLUMN IF NOT EXISTS upi_id TEXT;
ALTER TABLE public.farmers ADD COLUMN IF NOT EXISTS upi_qr_url TEXT;
ALTER TABLE public.farmers ADD COLUMN IF NOT EXISTS bank_holder_name TEXT;
ALTER TABLE public.farmers ADD COLUMN IF NOT EXISTS bank_account_number TEXT;
ALTER TABLE public.farmers ADD COLUMN IF NOT EXISTS bank_ifsc TEXT;

COMMENT ON COLUMN public.farmers.upi_id IS 'Farmer UPI ID e.g. name@upi for receiving payments';
COMMENT ON COLUMN public.farmers.upi_qr_url IS 'URL to farmer UPI QR image - shown to buyers on product page';
COMMENT ON COLUMN public.farmers.bank_holder_name IS 'Bank account holder name for NEFT/IMPS';
COMMENT ON COLUMN public.farmers.bank_account_number IS 'Bank account number';
COMMENT ON COLUMN public.farmers.bank_ifsc IS 'Bank IFSC code';
