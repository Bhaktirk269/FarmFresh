// Supabase Edge Function: Creates Razorpay UPI QR Code for scan-to-pay (Amazon-style)
// Deploy: supabase functions deploy create-razorpay-qr
// Requires: RAZORPAY_KEY_ID, RAZORPAY_KEY_SECRET
// Note: QR Codes must be enabled on your Razorpay account - contact Razorpay support if needed.

import { serve } from "https://deno.land/std@0.168.0/http/server.ts";

const RAZORPAY_QR_URL = "https://api.razorpay.com/v1/payments/qr_codes";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, content-type, x-client-info, apikey",
};

serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response(null, {
      headers: {
        "Access-Control-Allow-Origin": "*",
        "Access-Control-Allow-Headers": "authorization, content-type, x-client-info, apikey",
        "Access-Control-Allow-Methods": "POST, OPTIONS",
      },
    });
  }
  const keyId = Deno.env.get("RAZORPAY_KEY_ID")?.trim();
  const keySecret = Deno.env.get("RAZORPAY_KEY_SECRET")?.trim();
  if (!keyId || !keySecret) {
    return Response.json({ error: "Razorpay not configured — add RAZORPAY_KEY_ID and RAZORPAY_KEY_SECRET in Supabase Edge Function Secrets" }, { status: 500, headers: cors });
  }
  if (!keyId.startsWith("rzp_test_") && !keyId.startsWith("rzp_live_")) {
    return Response.json({
      error:
        "Invalid RAZORPAY_KEY_ID: it must start with rzp_test_ or rzp_live_ (copy Key ID from Razorpay Dashboard → API Keys, not a random string).",
    }, { status: 400, headers: cors });
  }
  try {
    const { amount } = await req.json();
    const amountPaise = Math.max(100, Math.round(Number(amount) || 0));
    const auth = btoa(`${keyId}:${keySecret}`);
    // Single-use QR: expires after payment or in 15 minutes
    const closeBy = Math.floor(Date.now() / 1000) + 15 * 60;
    const res = await fetch(RAZORPAY_QR_URL, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Basic ${auth}` },
      body: JSON.stringify({
        type: "upi_qr",
        name: "FarmFresh Advance",
        usage: "single_use",
        fixed_amount: true,
        payment_amount: amountPaise,
        description: "Advance payment to reserve your order",
        close_by: closeBy,
        notes: { purpose: "farmfresh_checkout" },
      }),
    });
    const data = await res.json();
    if (!res.ok) {
      const desc = data?.error?.description;
      const code = data?.error?.code;
      let msg = typeof desc === "string" ? desc : typeof data?.error === "string" ? data.error : "QR creation failed";
      if (code && typeof msg === "string") msg = `${msg} (${code})`;
      if (/authentication|credential|invalid.*key|incorrect/i.test(String(msg))) {
        msg =
          "Razorpay rejected the API keys. Paste exact Key ID (starts with rzp_test_ or rzp_live_) and Key Secret from https://dashboard.razorpay.com/app/keys — regenerate keys if needed.";
      } else if (/not enabled|feature|upi_qr|qr.?code|not.*activated/i.test(String(msg))) {
        msg +=
          " Ask Razorpay to enable UPI QR / QR Codes on your merchant account (often required for type upi_qr).";
      }
      return Response.json({ error: msg }, { status: 400, headers: cors });
    }
    return Response.json(
      {
        qrId: data.id,
        imageUrl: data.image_url,
        closeBy: data.close_by,
        amountPaise: data.payment_amount,
      },
      { headers: cors }
    );
  } catch (e) {
    return Response.json({ error: String(e) }, { status: 500, headers: cors });
  }
});
