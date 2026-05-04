import { useEffect, useMemo, useState } from "react";
import { useParams, Link } from "react-router-dom";
import Navbar from "@/components/Navbar";
import Footer from "@/components/Footer";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { invokeEdgeFunction } from "@/lib/invokeEdgeFunction";
import { Loader2 } from "lucide-react";

type PublicShipment = {
  id: string;
  order_id: string;
  carrier: string | null;
  tracking_number: string | null;
  tracking_url: string | null;
  status: string;
  sla_promised_at: string | null;
  last_note: string | null;
  updated_at: string;
};

const STATUS_OPTIONS = [
  { value: "booking", label: "Booking" },
  { value: "picked_up", label: "Picked up" },
  { value: "in_transit", label: "In transit" },
  { value: "out_for_delivery", label: "Out for delivery" },
  { value: "delivered", label: "Delivered" },
  { value: "exception", label: "Exception" },
] as const;

export default function CarrierUpdateShipment() {
  const { token } = useParams();
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [shipment, setShipment] = useState<PublicShipment | null>(null);
  const [status, setStatus] = useState("in_transit");
  const [note, setNote] = useState("");

  const tokenUuid = useMemo(() => (token || "").trim(), [token]);

  useEffect(() => {
    let cancelled = false;
    if (!tokenUuid) {
      setLoading(false);
      return;
    }
    void (async () => {
      setLoading(true);
      try {
        const { data, error } = await (supabase as unknown as { rpc: (fn: string, args: unknown) => Promise<{ data: unknown; error: { message?: string } | null }> }).rpc(
          "get_carrier_shipment_public",
          { p_token: tokenUuid }
        );
        if (cancelled) return;
        if (error) throw new Error(error.message || "Could not load shipment.");
        const s = (data as { shipment?: PublicShipment | null } | null)?.shipment ?? null;
        setShipment(s);
        if (s?.status) setStatus(String(s.status));
        if (s?.last_note) setNote(String(s.last_note));
      } catch (e) {
        if (!cancelled) {
          toast.error(e instanceof Error ? e.message : "Could not load shipment.");
          setShipment(null);
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [tokenUuid]);

  const submit = async () => {
    if (!tokenUuid) {
      toast.error("Invalid link.");
      return;
    }
    setSaving(true);
    try {
      const { error } = await (supabase as unknown as { rpc: (fn: string, args: unknown) => Promise<{ error: { message?: string } | null }> }).rpc(
        "carrier_update_shipment_by_token",
        { p_token: tokenUuid, p_status: status, p_last_note: note.trim() || null }
      );
      if (error) throw new Error(error.message || "Update failed.");
      toast.success("Status updated.");
      if (String(status).toLowerCase() === "delivered" && shipment?.order_id) {
        const { data, error: mailErr } = await invokeEdgeFunction<{
          ok?: boolean;
          sent?: boolean;
          reason?: string;
          emailsSent?: string[];
          smsSent?: string[];
        }>("send-order-emails", { orderId: shipment.order_id, event: "delivered" }, { bearer: "anon" });
        if (mailErr) {
          toast.error(`Email/SMS not sent: ${mailErr}`);
        } else {
          const emails = Array.isArray(data?.emailsSent) ? data!.emailsSent! : [];
          const sms = Array.isArray(data?.smsSent) ? data!.smsSent! : [];
          if (emails.length === 0 && sms.length === 0) {
            toast.warning(
              data?.reason ||
                "No email or SMS was sent. Check emails in the database, redeploy send-order-emails, and Resend logs."
            );
          }
        }
      }
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Update failed.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="min-h-screen bg-background flex flex-col">
      <Navbar />
      <div className="pt-24 pb-20 container mx-auto px-4 max-w-xl w-full flex-1">
        <Card>
          <CardHeader>
            <CardTitle>Update delivery status</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            {loading ? (
              <div className="flex items-center justify-center py-10">
                <Loader2 className="w-6 h-6 animate-spin text-primary" />
              </div>
            ) : !tokenUuid || !shipment ? (
              <div className="space-y-2">
                <p className="text-sm text-muted-foreground">
                  This link is invalid or expired. Ask the seller for a fresh courier update link.
                </p>
                <Button asChild variant="outline" size="sm">
                  <Link to="/">Back to home</Link>
                </Button>
              </div>
            ) : (
              <>
                <div className="rounded-lg border border-border bg-muted/20 p-3 text-sm">
                  <p>
                    <span className="text-muted-foreground">Courier:</span>{" "}
                    <span className="font-medium text-foreground">{shipment.carrier || "—"}</span>
                  </p>
                  <p>
                    <span className="text-muted-foreground">AWB:</span>{" "}
                    <span className="font-medium text-foreground">{shipment.tracking_number || "—"}</span>
                  </p>
                  <p className="text-xs text-muted-foreground mt-1">
                    Last updated: {new Date(shipment.updated_at).toLocaleString("en-IN")}
                  </p>
                </div>

                <div className="space-y-2">
                  <Label htmlFor="status">Shipment status</Label>
                  <select
                    id="status"
                    value={status}
                    onChange={(e) => setStatus(e.target.value)}
                    className="w-full border rounded-md px-3 py-2 bg-background"
                  >
                    {STATUS_OPTIONS.map((o) => (
                      <option key={o.value} value={o.value}>
                        {o.label}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="space-y-2">
                  <Label htmlFor="note">Note (optional)</Label>
                  <Textarea
                    id="note"
                    value={note}
                    onChange={(e) => setNote(e.target.value)}
                    placeholder="e.g. Reached Tumakuru hub / Out for delivery / Delivered to gate security"
                    rows={3}
                  />
                </div>

                <div className="flex justify-end gap-2 pt-2">
                  <Button variant="outline" type="button" onClick={() => window.location.reload()}>
                    Refresh
                  </Button>
                  <Button type="button" onClick={submit} disabled={saving}>
                    {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : "Update status"}
                  </Button>
                </div>
              </>
            )}
          </CardContent>
        </Card>
      </div>
      <Footer />
    </div>
  );
}

