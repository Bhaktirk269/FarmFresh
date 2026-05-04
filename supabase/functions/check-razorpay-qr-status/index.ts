// Supabase Edge Function: Check Razorpay QR payment status for real-time polling
// Deploy: supabase functions deploy check-razorpay-qr-status

import { serve } from "https://deno.land/std@0.168.0/http/server.ts";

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
    return Response.json({ error: "Razorpay not configured — add Secrets" }, { status: 500, headers: cors });
  }
  try {
    const { qrId } = await req.json();
    if (!qrId) {
      return Response.json({ error: "qrId required" }, { status: 400, headers: cors });
    }
    const auth = btoa(`${keyId}:${keySecret}`);
    const res = await fetch(
      `https://api.razorpay.com/v1/payments/qr_codes/${qrId}`,
      { headers: { Authorization: `Basic ${auth}` } }
    );
    const data = await res.json();
    if (!res.ok) {
      return Response.json({ error: data?.error?.description || "QR not found" }, { status: 400, headers: cors });
    }
    const paid = data.status === "closed" && data.close_reason === "paid";
    // Optionally fetch payment ID for confirmation
    let paymentId: string | null = null;
    if (paid && data.payments_count_received > 0) {
      const payRes = await fetch(
        `https://api.razorpay.com/v1/payments/qr_codes/${qrId}/payments?count=1`,
        { headers: { Authorization: `Basic ${auth}` } }
      );
      const payData = await payRes.json();
      if (payData?.items?.[0]?.status === "captured") {
        paymentId = payData.items[0].id;
      }
    }
    return Response.json(
      {
        status: data.status,
        paid,
        paymentId,
        closeReason: data.close_reason,
      },
      { headers: cors }
    );
  } catch (e) {
    return Response.json({ error: String(e) }, { status: 500, headers: cors });
  }
});
