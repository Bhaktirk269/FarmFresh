// Supabase Edge Function: order notifications to buyer + farmers (email and/or SMS)
// Deploy: supabase functions deploy send-order-emails
//
// Required secrets (Supabase → Edge Functions → Secrets):
// - SUPABASE_URL
// - SUPABASE_SERVICE_ROLE_KEY
//
// Email (Resend) — optional but recommended:
// - RESEND_API_KEY
// - EMAIL_FROM (verified domain in Resend, e.g. "FarmFresh <orders@yourdomain.com>")
//
// SMS (Twilio) — optional:
// - TWILIO_ACCOUNT_SID
// - TWILIO_AUTH_TOKEN
// - TWILIO_PHONE_NUMBER (E.164, e.g. +12025550100) — or use Messaging Service SID as From in Twilio dashboard patterns
//
// If neither Resend nor Twilio is configured, the function returns { ok: true, sent: false } so checkout/confirm is not blocked.

import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.49.1";
import { Resend } from "https://esm.sh/resend@3.2.0";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, content-type, x-client-info, apikey",
};

type OrderRow = {
  id: string;
  consumer_id: string | null;
  guest_email?: string | null;
  guest_name?: string | null;
  guest_phone?: string | null;
  access_token?: string | null;
  status?: string | null;
  total_amount: number;
  delivery_city: string;
  delivery_state: string;
  delivery_address: string;
  delivery_pincode?: string | null;
  created_at: string;
};

type OrderEmailEvent = "placed" | "confirmed" | "delivered";

function normalizePhoneE164(raw: string | null | undefined): string | null {
  if (!raw || typeof raw !== "string") return null;
  const t = raw.trim();
  if (!t) return null;
  if (t.startsWith("+")) {
    const d = t.replace(/\D/g, "");
    return d.length >= 10 ? `+${d}` : null;
  }
  const d = t.replace(/\D/g, "");
  if (d.length === 10) return `+91${d}`;
  if (d.length === 11 && d.startsWith("0")) return `+91${d.slice(1)}`;
  if (d.length === 12 && d.startsWith("91")) return `+${d}`;
  return null;
}

async function sendTwilioSms(to: string, body: string): Promise<{ ok: boolean; error?: string }> {
  const sid = Deno.env.get("TWILIO_ACCOUNT_SID")?.trim();
  const token = Deno.env.get("TWILIO_AUTH_TOKEN")?.trim();
  const from = Deno.env.get("TWILIO_PHONE_NUMBER")?.trim();
  if (!sid || !token || !from) {
    return { ok: false, error: "Twilio env not set" };
  }
  const auth = btoa(`${sid}:${token}`);
  const text = body.length > 1500 ? `${body.slice(0, 1497)}...` : body;
  const form = new URLSearchParams({ To: to, From: from, Body: text });
  const res = await fetch(`https://api.twilio.com/2010-04-01/Accounts/${sid}/Messages.json`, {
    method: "POST",
    headers: {
      Authorization: `Basic ${auth}`,
      "Content-Type": "application/x-www-form-urlencoded",
    },
    body: form,
  });
  if (!res.ok) {
    const errText = await res.text();
    return { ok: false, error: errText.slice(0, 500) };
  }
  return { ok: true };
}

function escapeHtml(s: string): string {
  return s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function orderEmailHtmlWrapper(title: string, inner: string): string {
  return `<!DOCTYPE html>
<html lang="en"><head><meta charset="utf-8"/><meta name="viewport" content="width=device-width"/><title>${escapeHtml(title)}</title></head>
<body style="margin:0;font-family:system-ui,-apple-system,Segoe UI,Roboto,sans-serif;background:#f4f4f0;color:#1a1a1a;">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background:#f4f4f0;padding:24px 12px;">
    <tr><td align="center">
      <table role="presentation" width="100%" style="max-width:560px;background:#fff;border-radius:12px;overflow:hidden;border:1px solid #e5e5e0;">
        <tr><td style="background:#166534;color:#fff;padding:20px 24px;font-size:18px;font-weight:700;">FarmFresh</td></tr>
        <tr><td style="padding:24px;">${inner}</td></tr>
        <tr><td style="padding:16px 24px;font-size:12px;color:#666;border-top:1px solid #eee;">This is an automated message. For help, reply to support or visit our Help section.</td></tr>
      </table>
    </td></tr>
  </table>
</body></html>`;
}

serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response(null, {
      headers: {
        ...cors,
        "Access-Control-Allow-Methods": "POST, OPTIONS",
      },
    });
  }

  try {
    const SUPABASE_URL = Deno.env.get("SUPABASE_URL")?.trim();
    const SERVICE_ROLE = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")?.trim();
    if (!SUPABASE_URL || !SERVICE_ROLE) {
      return Response.json({ error: "Supabase service role not configured" }, { status: 500, headers: cors });
    }

    const { orderId, event } = (await req.json().catch(() => ({}))) as { orderId?: string; event?: OrderEmailEvent };
    if (!orderId) {
      return Response.json({ error: "Missing orderId" }, { status: 400, headers: cors });
    }
    const emailEvent: OrderEmailEvent =
      event === "confirmed" ? "confirmed" : event === "delivered" ? "delivered" : "placed";

    const admin = createClient(SUPABASE_URL, SERVICE_ROLE, {
      auth: { persistSession: false, autoRefreshToken: false },
    });

    const { data: order, error: orderErr } = await admin
      .from("orders")
      .select(
        "id, consumer_id, guest_email, guest_name, guest_phone, access_token, status, total_amount, delivery_city, delivery_state, delivery_address, delivery_pincode, created_at",
      )
      .eq("id", orderId)
      .single();
    if (orderErr || !order) {
      return Response.json({ error: orderErr?.message || "Order not found" }, { status: 404, headers: cors });
    }

    const { data: items, error: itemsErr } = await admin
      .from("order_items")
      .select("farmer_id, product_name, quantity, unit_price")
      .eq("order_id", orderId);
    if (itemsErr) {
      return Response.json({ error: itemsErr.message }, { status: 500, headers: cors });
    }

    const farmerIds = Array.from(new Set((items ?? []).map((i: { farmer_id: string }) => String(i.farmer_id)).filter(Boolean)));
    let farmersRes = await admin
      .from("farmers")
      .select("id, user_id, full_name, farmer_display_id, email, contact_number")
      .in("id", farmerIds);
    if (farmersRes.error && /email.*farmers|column.*email|does not exist|schema cache/i.test(farmersRes.error.message || "")) {
      farmersRes = await admin
        .from("farmers")
        .select("id, user_id, full_name, farmer_display_id, contact_number")
        .in("id", farmerIds);
    }
    const { data: farmers } = farmersRes;

    const ord = order as OrderRow;
    let buyerEmail: string | null = null;
    let buyerPhone: string | null = null;
    if (ord.consumer_id) {
      const { data: buyerProfile } = await admin.from("profiles").select("email, phone").eq("user_id", ord.consumer_id).maybeSingle();
      const buyerUser = await admin.auth.admin.getUserById(ord.consumer_id);
      buyerEmail =
        (buyerProfile as { email?: string } | null)?.email?.trim() || buyerUser.data.user?.email?.trim() || null;
      buyerPhone =
        normalizePhoneE164((buyerProfile as { phone?: string } | null)?.phone) ||
        normalizePhoneE164(buyerUser.data.user?.phone) ||
        null;
    } else {
      buyerEmail = ord.guest_email?.trim() || null;
      buyerPhone = normalizePhoneE164(ord.guest_phone) || null;
    }

    const publicAppUrl = Deno.env.get("PUBLIC_APP_URL")?.trim().replace(/\/$/, "") || "";
    const guestTrackUrl =
      !ord.consumer_id && ord.access_token && publicAppUrl
        ? `${publicAppUrl}/order-confirmation/${ord.id}?token=${ord.access_token}`
        : "";

    type FarmerContact = { email: string | null; phone: string | null; farmerName: string };
    const farmerContacts: FarmerContact[] = [];
    for (const f of farmers ?? []) {
      const fr = f as {
        email?: string | null;
        user_id: string;
        full_name?: string | null;
        contact_number?: string | null;
      };
      let email: string | null = fr.email?.trim?.() ? String(fr.email).trim() : null;
      if (!email) {
        const u = await admin.auth.admin.getUserById(fr.user_id);
        email = u.data.user?.email?.trim() ?? null;
      }
      let phone = normalizePhoneE164(fr.contact_number);
      if (!phone) {
        const u = await admin.auth.admin.getUserById(fr.user_id);
        phone = normalizePhoneE164(u.data.user?.phone);
      }
      farmerContacts.push({
        email,
        phone,
        farmerName: fr.full_name ?? "Farmer",
      });
    }

    const orderLinesText = (items ?? [])
      .map((i: { product_name: string; quantity: number; unit_price: number }) =>
        `- ${i.product_name} × ${i.quantity} (₹${Number(i.unit_price).toFixed(2)})`)
      .join("\n");

    const orderLinesHtml = (items ?? [])
      .map((i: { product_name: string; quantity: number; unit_price: number }) =>
        `<tr><td style="padding:8px 0;border-bottom:1px solid #eee;">${escapeHtml(i.product_name)} × ${i.quantity}</td><td align="right" style="padding:8px 0;border-bottom:1px solid #eee;">₹${Number(i.unit_price).toFixed(2)}</td></tr>`)
      .join("");

    const isConfirmed = emailEvent === "confirmed" || String(ord.status || "").toLowerCase() === "confirmed";
    const isDelivered = emailEvent === "delivered" || String(ord.status || "").toLowerCase() === "delivered";

    const subjectBuyer = isDelivered
      ? `FarmFresh order delivered: ${orderId.slice(0, 8)}`
      : isConfirmed
        ? `FarmFresh order confirmed: ${orderId.slice(0, 8)}`
        : `FarmFresh order placed: ${orderId.slice(0, 8)}`;

    const buyerText = isDelivered
      ? `Your FarmFresh order was delivered.\n\nOrder: ${orderId.slice(0, 8)}\nTotal: ₹${Number(ord.total_amount).toFixed(2)}\nDeliver to: ${ord.delivery_city}, ${ord.delivery_state}\nAddress: ${ord.delivery_address}\n\nItems:\n${orderLinesText}\n\n${ord.consumer_id ? "You can view details in Buyer Dashboard." : guestTrackUrl ? `Track: ${guestTrackUrl}` : "Thank you for shopping with FarmFresh."}`
      : isConfirmed
        ? `Your FarmFresh order was confirmed.\n\nOrder: ${orderId.slice(0, 8)}\nTotal: ₹${Number(ord.total_amount).toFixed(2)}\nDeliver to: ${ord.delivery_city}, ${ord.delivery_state}\nAddress: ${ord.delivery_address}\n\nItems:\n${orderLinesText}\n\n${ord.consumer_id ? "Track your order in Buyer Dashboard." : guestTrackUrl ? `Track: ${guestTrackUrl}` : "Keep this email for your records."}`
        : `Your FarmFresh order was placed.\n\nOrder: ${orderId.slice(0, 8)}\nTotal: ₹${Number(ord.total_amount).toFixed(2)}\nDeliver to: ${ord.delivery_city}, ${ord.delivery_state}\nAddress: ${ord.delivery_address}\n\nItems:\n${orderLinesText}\n\n${ord.consumer_id ? "Track your order in the app." : guestTrackUrl ? `Track: ${guestTrackUrl}` : "Thank you for shopping with FarmFresh."}`;

    const buyerHtmlInner = `
      <h1 style="margin:0 0 16px;font-size:20px;">${isDelivered ? "Order delivered" : isConfirmed ? "Order confirmed" : "Order received"}</h1>
      <p style="margin:0 0 16px;color:#444;line-height:1.5;">Hi${ord.guest_name ? ` ${escapeHtml(ord.guest_name)}` : ""}, ${isDelivered ? "your order was delivered." : isConfirmed ? "the farmer confirmed your order." : "we have received your order."}</p>
      <table role="presentation" width="100%" style="margin:16px 0;background:#f9faf8;border-radius:8px;padding:12px;">
        <tr><td style="font-size:13px;color:#555;">Order</td><td align="right" style="font-family:monospace;font-size:13px;">${escapeHtml(orderId.slice(0, 8))}…</td></tr>
        <tr><td style="font-size:13px;color:#555;">Total</td><td align="right" style="font-weight:700;">₹${Number(ord.total_amount).toFixed(2)}</td></tr>
        <tr><td colspan="2" style="padding-top:8px;font-size:13px;color:#555;">${escapeHtml(ord.delivery_address)}, ${escapeHtml(ord.delivery_city)}, ${escapeHtml(ord.delivery_state)}${ord.delivery_pincode ? ` — ${escapeHtml(ord.delivery_pincode)}` : ""}</td></tr>
      </table>
      <table role="presentation" width="100%" cellspacing="0" style="margin:16px 0;">${orderLinesHtml}</table>
      ${guestTrackUrl ? `<p style="margin:16px 0;"><a href="${guestTrackUrl.replace(/"/g, "&quot;")}" style="display:inline-block;background:#166534;color:#fff;text-decoration:none;padding:12px 20px;border-radius:8px;font-weight:600;">View order &amp; tracking</a></p>` : ord.consumer_id ? `<p style="margin:16px 0;font-size:14px;">Open <strong>Buyer Dashboard → My Orders</strong> for tracking and GST invoice.</p>` : `<p style="margin:16px 0;font-size:14px;">Save this email for your records.</p>`}
    `;
    const buyerHtml = orderEmailHtmlWrapper(subjectBuyer, buyerHtmlInner);

    const subjectFarmer = isDelivered
      ? `FarmFresh delivered (sale completed): ${orderId.slice(0, 8)}`
      : isConfirmed
        ? `FarmFresh order confirmed: ${orderId.slice(0, 8)}`
        : `New FarmFresh order: ${orderId.slice(0, 8)}`;

    const farmerText = isDelivered
      ? `Delivered — your sale is completed.\n\nOrder: ${orderId.slice(0, 8)}\nTotal: ₹${Number(ord.total_amount).toFixed(2)}\nDelivery: ${ord.delivery_city}, ${ord.delivery_state}\n\nItems:\n${orderLinesText}\n\nFarmer Dashboard → Buyer orders.`
      : isConfirmed
        ? `A FarmFresh order with your product(s) was confirmed.\n\nOrder: ${orderId.slice(0, 8)}\nTotal: ₹${Number(ord.total_amount).toFixed(2)}\nDelivery: ${ord.delivery_city}, ${ord.delivery_state}\n\nItems:\n${orderLinesText}\n\nFarmer Dashboard → Buyer orders.`
        : `New FarmFresh order for your listing(s).\n\nOrder: ${orderId.slice(0, 8)}\nTotal: ₹${Number(ord.total_amount).toFixed(2)}\nDelivery: ${ord.delivery_city}, ${ord.delivery_state}\n\nItems:\n${orderLinesText}\n\nFarmer Dashboard → Buyer orders.`;

    const farmerHtmlInner = `
      <h1 style="margin:0 0 16px;font-size:20px;">${isDelivered ? "Delivered — sale completed" : isConfirmed ? "Order marked successful" : "New order"}</h1>
      <p style="margin:0 0 16px;color:#444;">Order <strong>${escapeHtml(orderId.slice(0, 8))}…</strong> · ₹${Number(ord.total_amount).toFixed(2)}</p>
      <p style="margin:0 0 16px;font-size:14px;color:#555;">Deliver to: ${escapeHtml(ord.delivery_city)}, ${escapeHtml(ord.delivery_state)}</p>
      <table role="presentation" width="100%" cellspacing="0" style="margin:16px 0;">${orderLinesHtml}</table>
      <p style="margin:16px 0;font-size:14px;">${isDelivered ? "This order is marked as delivered." : "Add courier tracking in <strong>Farmer Dashboard</strong> when you ship."}</p>
    `;
    const farmerHtmlBase = orderEmailHtmlWrapper(subjectFarmer, farmerHtmlInner);

    const resendKey = Deno.env.get("RESEND_API_KEY")?.trim();
    const emailFrom = Deno.env.get("EMAIL_FROM")?.trim() || "";
    const twilioReady = Boolean(
      Deno.env.get("TWILIO_ACCOUNT_SID")?.trim() &&
        Deno.env.get("TWILIO_AUTH_TOKEN")?.trim() &&
        Deno.env.get("TWILIO_PHONE_NUMBER")?.trim(),
    );

    if (!resendKey && !twilioReady) {
      return Response.json(
        {
          ok: true,
          sent: false,
          reason: "No channel configured: set RESEND_API_KEY+EMAIL_FROM and/or Twilio secrets.",
          event: emailEvent,
        },
        { headers: cors },
      );
    }

    const emailsSent: string[] = [];
    const emailsFailed: string[] = [];
    const smsSent: string[] = [];
    const smsFailed: { to: string; error: string }[] = [];

    if (resendKey) {
      if (!emailFrom) {
        return Response.json(
          { error: "RESEND_API_KEY is set but EMAIL_FROM is missing (verified sender in Resend)." },
          { status: 500, headers: cors },
        );
      }
      const resend = new Resend(resendKey);

      if (buyerEmail) {
        const r = await resend.emails.send({
          from: emailFrom,
          to: buyerEmail,
          subject: subjectBuyer,
          text: buyerText,
          html: buyerHtml,
        });
        if (r && typeof r === "object" && "error" in r && (r as { error?: unknown }).error) {
          emailsFailed.push(`buyer:${buyerEmail}`);
        } else {
          emailsSent.push(buyerEmail);
        }
      }

      for (const f of farmerContacts) {
        if (!f.email) continue;
        const r = await resend.emails.send({
          from: emailFrom,
          to: f.email,
          subject: subjectFarmer,
          text: `${farmerText}\n\n— ${f.farmerName}`,
          html: farmerHtmlBase.replace(
            "</h1>",
            `</h1><p style="margin:0 0 12px;font-size:13px;color:#666;">Seller: ${escapeHtml(f.farmerName)}</p>`,
          ),
        });
        if (r && typeof r === "object" && "error" in r && (r as { error?: unknown }).error) {
          emailsFailed.push(`farmer:${f.email}`);
        } else {
          emailsSent.push(f.email);
        }
      }
    }

    if (twilioReady) {
      if (buyerPhone) {
        const r = await sendTwilioSms(buyerPhone, `${subjectBuyer}\n\n${buyerText}`);
        if (r.ok) smsSent.push(buyerPhone);
        else smsFailed.push({ to: buyerPhone, error: r.error || "SMS failed" });
      }
      const seenPhones = new Set<string>();
      for (const f of farmerContacts) {
        if (!f.phone || seenPhones.has(f.phone)) continue;
        seenPhones.add(f.phone);
        const r = await sendTwilioSms(f.phone, `${subjectFarmer}\n\n${farmerText}`);
        if (r.ok) smsSent.push(f.phone);
        else smsFailed.push({ to: f.phone, error: r.error || "SMS failed" });
      }
    }

    const anySent = emailsSent.length > 0 || smsSent.length > 0;
    return Response.json(
      {
        ok: true,
        sent: anySent,
        event: emailEvent,
        emailsSent,
        emailsFailed,
        smsSent,
        smsFailed,
      },
      { headers: cors },
    );
  } catch (e) {
    return Response.json({ error: String(e) }, { status: 500, headers: cors });
  }
});
