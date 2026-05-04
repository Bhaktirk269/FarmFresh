import { useEffect, useState } from "react";
import { Link, useParams, useSearchParams } from "react-router-dom";
import Navbar from "@/components/Navbar";
import Footer from "@/components/Footer";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { supabase } from "@/integrations/supabase/client";
import { OrderTimeline } from "@/components/OrderTimeline";
import { OrderInvoiceView } from "@/components/OrderInvoiceView";
import { Loader2 } from "lucide-react";

type GuestPayload = {
  order: {
    id: string;
    status: string;
    total_amount: number;
    advance_paid?: boolean;
    delivery_address: string;
    delivery_city: string;
    delivery_state: string;
    delivery_pincode: string;
    guest_email?: string | null;
    guest_name?: string | null;
    guest_phone?: string | null;
    created_at: string;
  };
  items: { product_name: string; quantity: number; unit_price: number; farmer_id: string }[];
  shipment?: Record<string, unknown> | null;
  seller?: { full_name: string; gst_number: string | null; address: string | null } | null;
};

const OrderConfirmation = () => {
  const { orderId } = useParams<{ orderId: string }>();
  const [searchParams] = useSearchParams();
  const token = searchParams.get("token") || "";
  const [data, setData] = useState<GuestPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!orderId || !token) {
      setError("Missing order link.");
      setLoading(false);
      return;
    }
    let cancelled = false;
    (async () => {
      const { data: raw, error: rpcErr } = await supabase.rpc("get_guest_order_public", {
        p_order_id: orderId,
        p_access_token: token,
      });
      if (cancelled) return;
      if (rpcErr || !raw) {
        setError(rpcErr?.message || "Order not found or link expired.");
        setLoading(false);
        return;
      }
      setData(raw as unknown as GuestPayload);
      setLoading(false);
    })();
    return () => {
      cancelled = true;
    };
  }, [orderId, token]);

  const printInvoice = () => {
    window.print();
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-background">
        <Navbar />
        <div className="pt-24 flex justify-center py-20">
          <Loader2 className="w-8 h-8 animate-spin text-primary" />
        </div>
        <Footer />
      </div>
    );
  }

  if (error || !data) {
    return (
      <div className="min-h-screen bg-background">
        <Navbar />
        <div className="pt-24 container mx-auto px-4 max-w-lg text-center py-16">
          <p className="text-destructive">{error || "Unable to load order."}</p>
          <Button asChild className="mt-6">
            <Link to="/">Home</Link>
          </Button>
        </div>
        <Footer />
      </div>
    );
  }

  const o = data.order;
  const shipment = (data.shipment || null) as GuestPayload["shipment"];
  const shipLite = shipment
    ? {
        carrier: shipment.carrier as string | null | undefined,
        tracking_number: shipment.tracking_number as string | null | undefined,
        tracking_url: shipment.tracking_url as string | null | undefined,
        status: shipment.status as string | null | undefined,
        sla_promised_at: shipment.sla_promised_at as string | null | undefined,
        last_note: shipment.last_note as string | null | undefined,
      }
    : null;
  const seller = data.seller;

  return (
    <div className="min-h-screen bg-background">
      <Navbar />
      <div className="pt-24 pb-20 container mx-auto px-4 max-w-2xl space-y-6">
        <Card>
          <CardContent className="pt-6 space-y-2">
            <h1 className="font-serif text-2xl font-bold">Thank you — order received</h1>
            <p className="text-sm text-muted-foreground">
              Order <span className="font-mono">{o.id.slice(0, 8)}</span> · ₹{Number(o.total_amount).toFixed(2)}
            </p>
            <p className="text-sm">
              We sent a confirmation to <strong>{o.guest_email}</strong> if email delivery is configured.
            </p>
            <div className="flex flex-wrap gap-2 pt-2">
              <Button variant="outline" size="sm" onClick={printInvoice}>
                Print GST invoice (sample)
              </Button>
              <Button asChild variant="secondary" size="sm">
                <Link to="/products">Continue shopping</Link>
              </Button>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="pt-6">
            <OrderTimeline
              orderStatus={o.status}
              advancePaid={!!o.advance_paid}
              createdAt={o.created_at}
              shipment={shipLite}
            />
          </CardContent>
        </Card>

        <div className="print:block hidden print:visible" />
        <div id="guest-invoice" className="print:block">
          <OrderInvoiceView
            order={o}
            lines={data.items.map((i) => ({ product_name: i.product_name, quantity: i.quantity, unit_price: i.unit_price }))}
            buyerDisplay={o.guest_name || "Guest buyer"}
            buyerEmail={o.guest_email}
            sellerName={seller?.full_name || "Seller"}
            sellerGstin={seller?.gst_number}
            sellerAddress={seller?.address}
          />
        </div>
      </div>
      <Footer />
    </div>
  );
};

export default OrderConfirmation;
