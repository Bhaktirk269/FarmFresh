// Guest checkout: creates order + line items server-side (prices from DB). Deploy: supabase functions deploy guest-checkout
import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.49.1";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, content-type, x-client-info, apikey",
};

type Line = { product_id?: string; quantity?: number };

serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response(null, {
      headers: { ...cors, "Access-Control-Allow-Methods": "POST, OPTIONS" },
    });
  }

  try {
    const SUPABASE_URL = Deno.env.get("SUPABASE_URL")?.trim();
    const SERVICE_ROLE = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")?.trim();
    if (!SUPABASE_URL || !SERVICE_ROLE) {
      return Response.json({ error: "Server not configured" }, { status: 500, headers: cors });
    }

    const body = (await req.json().catch(() => ({}))) as {
      guestEmail?: string;
      guestName?: string;
      guestPhone?: string;
      deliveryAddress?: string;
      deliveryCity?: string;
      deliveryState?: string;
      deliveryPincode?: string;
      advancePaid?: boolean;
      items?: Line[];
    };

    const email = String(body.guestEmail ?? "").trim();
    const name = String(body.guestName ?? "").trim();
    const phone = String(body.guestPhone ?? "").trim().slice(0, 20);
    const address = String(body.deliveryAddress ?? "").trim();
    const city = String(body.deliveryCity ?? "").trim();
    const state = String(body.deliveryState ?? "").trim();
    const pin = String(body.deliveryPincode ?? "").replace(/\D/g, "").slice(0, 6);
    const lines = Array.isArray(body.items) ? body.items : [];
    const advancePaid = Boolean(body.advancePaid);

    if (!email || !email.includes("@")) {
      return Response.json({ error: "Valid guest email required" }, { status: 400, headers: cors });
    }
    if (!name || !address || !city || !state || pin.length !== 6) {
      return Response.json({ error: "Full delivery details and 6-digit pincode required" }, { status: 400, headers: cors });
    }
    if (lines.length === 0) {
      return Response.json({ error: "Cart is empty" }, { status: 400, headers: cors });
    }

    const admin = createClient(SUPABASE_URL, SERVICE_ROLE, {
      auth: { persistSession: false, autoRefreshToken: false },
    });

    const productIds = [...new Set(lines.map((l) => String(l.product_id || "").trim()).filter(Boolean))];
    if (productIds.length === 0) {
      return Response.json({ error: "Invalid line items" }, { status: 400, headers: cors });
    }

    const { data: products, error: pErr } = await admin
      .from("products")
      .select("id, name, price, farmer_id, is_active")
      .in("id", productIds);
    if (pErr || !products?.length) {
      return Response.json({ error: pErr?.message || "Products not found" }, { status: 400, headers: cors });
    }

    const pmap = new Map(products.map((p: { id: string }) => [p.id, p as Record<string, unknown>]));
    let total = 0;
    const resolved: { product_id: string; farmer_id: string; quantity: number; unit_price: number; product_name: string }[] = [];

    for (const line of lines) {
      const pid = String(line.product_id || "").trim();
      const qty = Math.max(1, Math.floor(Number(line.quantity) || 0));
      const p = pmap.get(pid) as { farmer_id: string; price: number; name: string; is_active?: boolean } | undefined;
      if (!p || p.is_active === false) {
        return Response.json({ error: `Product unavailable: ${pid}` }, { status: 400, headers: cors });
      }
      const unit = Number(p.price);
      if (!Number.isFinite(unit)) {
        return Response.json({ error: "Invalid product price" }, { status: 400, headers: cors });
      }
      total += unit * qty;
      resolved.push({
        product_id: pid,
        farmer_id: p.farmer_id,
        quantity: qty,
        unit_price: Number(unit.toFixed(2)),
        product_name: String(p.name || "Product"),
      });
    }

    const totalAmount = Number(total.toFixed(2));

    const baseOrder = {
      consumer_id: null as string | null,
      guest_email: email,
      guest_name: name || null,
      guest_phone: phone || null,
      status: "pending",
      delivery_address: address,
      delivery_city: city,
      delivery_state: state,
      delivery_pincode: pin,
      total_amount: totalAmount,
      advance_paid: advancePaid,
    };

    let ins = await admin.from("orders").insert(baseOrder).select("id, access_token").single();

    if (ins.error) {
      const msg = (ins.error.message || "").toLowerCase();
      const missingAdvance =
        msg.includes("advance_paid") && (msg.includes("column") || msg.includes("schema"));
      const missingGuest =
        msg.includes("guest_email") || msg.includes("access_token") || msg.includes("consumer_id");
      if (missingAdvance) {
        const { advance_paid: _a, ...rest } = baseOrder;
        ins = await admin
          .from("orders")
          .insert({ ...rest, consumer_id: null })
          .select("id, access_token")
          .single();
      } else if (missingGuest) {
        return Response.json(
          {
            error:
              "Database missing guest columns. Apply migration 20260502160000_commerce_delivery_guest_legal.sql (supabase db push).",
          },
          { status: 500, headers: cors },
        );
      }
      if (ins.error) {
        return Response.json({ error: ins.error.message || "Order insert failed" }, { status: 500, headers: cors });
      }
    }

    const orderRow = ins.data as { id: string; access_token: string };

    if (!orderRow?.id) {
      return Response.json({ error: "Order not created" }, { status: 500, headers: cors });
    }

    for (const r of resolved) {
      const { error: oiErr } = await admin.from("order_items").insert({
        order_id: orderRow.id,
        product_id: r.product_id,
        farmer_id: r.farmer_id,
        quantity: r.quantity,
        unit_price: r.unit_price,
        product_name: r.product_name,
      });
      if (oiErr) {
        await admin.from("orders").delete().eq("id", orderRow.id);
        return Response.json({ error: oiErr.message || "Line item failed" }, { status: 500, headers: cors });
      }
    }

    return Response.json(
      {
        ok: true,
        orderId: orderRow.id,
        accessToken: orderRow.access_token,
        total: totalAmount,
      },
      { headers: cors },
    );
  } catch (e) {
    return Response.json({ error: String(e) }, { status: 500, headers: cors });
  }
});
