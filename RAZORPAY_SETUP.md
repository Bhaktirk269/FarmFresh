# Razorpay Payment Setup (UPI QR + Card)

FarmFresh uses Razorpay for the advance payment at checkout. Buyers pay a small amount online (5% of total, min ₹50) to reserve stock, then pay the balance when collecting from the farmer.

## 1. Create a Razorpay account

1. Go to [razorpay.com](https://razorpay.com) and sign up
2. Complete KYC for live payments (or use Test Mode for development)
3. Dashboard → **Settings** → **API Keys** → Generate Key Pair
4. Copy **Key ID** and **Key Secret** (Test keys for dev, Live for production)

## 2. Enable QR Codes (for Scan-to-Pay)

**Real-time UPI QR** (Amazon-style) requires QR Codes to be enabled on your Razorpay account:
1. Contact [Razorpay Support](https://razorpay.com/support/#request) to enable QR Codes
2. Or: Razorpay Dashboard → **QR Codes** (if visible) — enable the product

## 3. Deploy the Supabase Edge Functions

### Option A: Supabase Dashboard

1. Go to [Supabase Dashboard](https://supabase.com/dashboard) → your project
2. **Edge Functions** → Create these functions and copy code from:
   - `create-razorpay-order` (for card/modal payments)
   - `create-razorpay-qr` (for UPI QR scan-to-pay)
   - `check-razorpay-qr-status` (for real-time payment polling)
3. **Settings** → **Edge Function Secrets** → Add:
   - `RAZORPAY_KEY_ID` = your Key ID
   - `RAZORPAY_KEY_SECRET` = your Key Secret

### Option B: Supabase CLI

```bash
cd supabase
supabase functions deploy create-razorpay-order
supabase functions deploy create-razorpay-qr
supabase functions deploy check-razorpay-qr-status
supabase secrets set RAZORPAY_KEY_ID=your_key_id
supabase secrets set RAZORPAY_KEY_SECRET=your_key_secret
```

## 4. Payment flows

- **Scan QR (default)**: Shows a real-time UPI QR code. Customer scans with GPay/PhonePe/Paytm. Payment status updates automatically like Amazon.
- **Card**: Opens Razorpay modal for debit/credit/net banking.
- **Fallback**: If QR is not available (e.g. account not enabled), app tries card modal, or places order without advance if Razorpay is not configured.

## 5. Test the checkout

- With Razorpay + QR enabled: "Pay ₹50 to Reserve" shows the QR code dialog. Scan with UPI app to pay. Status updates in real time.
- With Razorpay only (no QR): Falls back to card modal.
- Without Razorpay: Places order without advance payment (for testing).

## Test mode

Use Test keys from Razorpay Dashboard. For test UPI, use `success@razorpay` to simulate success.
