// Supabase Edge Function: Creates a Razorpay order for checkout
// Deploy: supabase functions deploy create-razorpay-order
// Set secrets: supabase secrets set RAZORPAY_KEY_ID=xxx RAZORPAY_KEY_SECRET=xxx

import { serve } from "https://deno.land/std@0.168.0/http/server.ts";

const RAZORPAY_URL = "https://api.razorpay.com/v1/orders";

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
        "Invalid RAZORPAY_KEY_ID: must start with rzp_test_ or rzp_live_ (from Razorpay Dashboard → API Keys).",
    }, { status: 400, headers: cors });
  }
  try {
    const { amount } = await req.json();
    const amountPaise = Math.max(100, Math.round(Number(amount) || 0));
    const auth = btoa(`${keyId}:${keySecret}`);
    const res = await fetch(RAZORPAY_URL, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Basic ${auth}` },
      body: JSON.stringify({
        amount: amountPaise,
        currency: "INR",
        receipt: `farmfresh_${Date.now()}`,
      }),
    });
    const data = await res.json();
    if (!res.ok) {
      return Response.json({ error: data.error?.description || "Razorpay order failed" }, { status: 400, headers: cors });
    }
    return Response.json(
      { orderId: data.id, keyId },
      { headers: cors }
    );
  } catch (e) {
    return Response.json({ error: String(e) }, { status: 500, headers: cors });
  }
});
