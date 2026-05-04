// Supabase Edge Function: Send farmer verification email/notification
// Deploy: supabase functions deploy send-farmer-verification-email
// Secrets (Resend):
// - RESEND_API_KEY
// - EMAIL_FROM

import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { Resend } from "https://esm.sh/resend@3.2.0";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, content-type, x-client-info, apikey",
};

const isEmail = (v: string) => v.includes("@") && v.includes(".");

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
    const resendKey = Deno.env.get("RESEND_API_KEY")?.trim();
    const fromEnv = Deno.env.get("EMAIL_FROM")?.trim();
    const from = fromEnv || "";
    if (!resendKey) {
      return Response.json({ error: "Email not configured: set RESEND_API_KEY in Supabase Secrets" }, { status: 500, headers: cors });
    }
    if (!from) {
      return Response.json(
        {
          error:
            "Email not configured: set EMAIL_FROM in Supabase Secrets (must be a verified sender/domain in Resend).",
        },
        { status: 500, headers: cors }
      );
    }
    if (!from.includes("@") || !from.includes("<") || !from.includes(">")) {
      return Response.json(
        {
          error:
            'Invalid EMAIL_FROM format. Use: "FarmFresh <no-reply@yourdomain.com>" with a verified domain in Resend.',
        },
        { status: 500, headers: cors }
      );
    }

    const { email, fullName } = (await req.json().catch(() => ({}))) as { email?: string; fullName?: string };
    const to = String(email ?? "").trim();
    const name = String(fullName ?? "Farmer").trim() || "Farmer";
    if (!to || !isEmail(to)) return Response.json({ error: "Invalid email" }, { status: 400, headers: cors });

    const resend = new Resend(resendKey);
    const result = await resend.emails.send({
      from,
      to,
      subject: "FarmFresh: Verification request received",
      text:
        `Hi ${name},\n\n` +
        `We received your verification request for your FarmFresh farmer profile.\n` +
        `Our team will review your details and update your verification status.\n\n` +
        `If any extra document is needed, we will contact you on this email.\n\n` +
        `Thanks,\nFarmFresh`,
    });

    // Important: don't claim "sent" if provider returned an error.
    const providerError =
      result && typeof result === "object" && "error" in result ? (result as { error?: unknown }).error : null;
    if (providerError) {
      return Response.json(
        { error: `Email provider error: ${String(providerError)}`, provider: "resend", result },
        { status: 502, headers: cors }
      );
    }

    return Response.json(
      {
        ok: true,
        sent: true,
        to,
        from,
        fromConfigured: true,
        provider: "resend",
        result,
      },
      { headers: cors }
    );
  } catch (e) {
    return Response.json({ error: String(e) }, { status: 500, headers: cors });
  }
});

