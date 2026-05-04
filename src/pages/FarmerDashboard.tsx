import { useEffect, useState, useRef, useCallback } from "react";
import { useNavigate, Link, useLocation } from "react-router-dom";
import { useAuth } from "@/hooks/useAuth";
import { supabase } from "@/integrations/supabase/client";
import Navbar from "@/components/Navbar";
import Footer from "@/components/Footer";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger } from "@/components/ui/alert-dialog";
import { Checkbox } from "@/components/ui/checkbox";
import { Loader2, Package, Plus, TrendingUp, Users, Pencil, Trash2, Camera, CheckCircle2, LayoutDashboard, ArrowUp, Handshake, ChevronRight, ShoppingCart, Cloud, Settings, HelpCircle, Search, LogOut, Truck } from "lucide-react";
import { toast } from "sonner";
import NotificationsPanel from "@/components/NotificationsPanel";
import { invokeEdgeFunction } from "@/lib/invokeEdgeFunction";
import type { FarmerDashboardLocationState } from "@/lib/farmerDashboardNavigation";

interface FarmerData {
  id: string;
  full_name: string;
  farmer_display_id: string;
  is_verified: boolean;
  address: string | null;
  contact_number: string | null;
}

interface Product {
  id: string;
  name: string;
  category: string;
  price: number;
  quantity: string;
  unit: string;
  is_active: boolean;
  description: string | null;
  image_url: string | null;
}

interface FarmerOrderSummary {
  id: string;
  status: string;
  total_amount: number;
  created_at: string;
  delivery_city: string;
  delivery_state: string;
  advance_paid?: boolean;
}

interface FarmerOrderGroup {
  order: FarmerOrderSummary;
  myItems: { id: string; product_name: string; quantity: number; unit_price: number }[];
}

function formatOrderStatusLabel(status: string): string {
  const s = status.toLowerCase();
  if (s === "confirmed") return "Successful";
  if (s === "pending") return "Pending";
  if (s === "shipped") return "Shipped";
  if (s === "delivered") return "Delivered";
  if (s === "cancelled") return "Cancelled";
  return status;
}

type DashboardSection = "dashboard" | "profile" | "products" | "photos-docs" | "buyer-tools" | "settings" | "help";

/** Auto-created row before farmer completes Personal details (step 1) on registration. */
function isPlaceholderFarmerProfile(d: FarmerData | null | undefined): boolean {
  if (!d) return true;
  const name = (d.full_name || "").trim().toLowerCase();
  const addr = (d.address || "").trim();
  return name === "seller" || addr === "Address not provided";
}

const FarmerDashboard = () => {
  const navigate = useNavigate();
  const location = useLocation();
  const { user, loading: authLoading } = useAuth();
  const [farmerData, setFarmerData] = useState<FarmerData | null>(null);
  const [products, setProducts] = useState<Product[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [editingProduct, setEditingProduct] = useState<Product | null>(null);
  const [isEditDialogOpen, setIsEditDialogOpen] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [activeSection, setActiveSection] = useState<DashboardSection>("dashboard");
  const [farmerOrderGroups, setFarmerOrderGroups] = useState<FarmerOrderGroup[]>([]);
  const [confirmingOrderId, setConfirmingOrderId] = useState<string | null>(null);
  const [shipmentOpen, setShipmentOpen] = useState(false);
  const [shipmentOrderId, setShipmentOrderId] = useState<string | null>(null);
  const [shipCarrier, setShipCarrier] = useState("");
  const [shipTracking, setShipTracking] = useState("");
  const [shipUrl, setShipUrl] = useState("");
  const [shipStatus, setShipStatus] = useState("booking");
  const [shipSla, setShipSla] = useState("");
  const [shipNote, setShipNote] = useState("");
  const [shipSaving, setShipSaving] = useState(false);
  const [carrierLink, setCarrierLink] = useState<string | null>(null);
  const [markDeliveredOrderId, setMarkDeliveredOrderId] = useState<string | null>(null);
  const [notifDialogOpen, setNotifDialogOpen] = useState(false);
  const [securityDialogOpen, setSecurityDialogOpen] = useState(false);
  const [privacyDialogOpen, setPrivacyDialogOpen] = useState(false);
  const [emailUpdatesEnabled, setEmailUpdatesEnabled] = useState(true);
  const [showPhoneToBuyers, setShowPhoneToBuyers] = useState(true);
  const [showAddressToBuyers, setShowAddressToBuyers] = useState(true);
  const [securityBusy, setSecurityBusy] = useState(false);
  const fetchIdRef = useRef(0);

  const settingsKey = useCallback(
    (suffix: string) => `ff_farmer_settings_v1:${user?.id ?? "anon"}:${suffix}`,
    [user?.id]
  );

  useEffect(() => {
    if (!user) return;
    const n = localStorage.getItem(settingsKey("email_updates"));
    const p = localStorage.getItem(settingsKey("privacy_show_phone"));
    const a = localStorage.getItem(settingsKey("privacy_show_address"));
    if (n != null) setEmailUpdatesEnabled(n === "true");
    if (p != null) setShowPhoneToBuyers(p === "true");
    if (a != null) setShowAddressToBuyers(a === "true");
  }, [user, settingsKey]);

  /**
   * Scope farmer notifications to the single farmer profile actually loaded on this dashboard.
   * This avoids any cross-farmer leakage if duplicate `farmers` rows exist for the same login.
   */
  const farmerProfileIdsForNotifications: string[] | null =
    authLoading || isLoading ? null : farmerData?.id ? [farmerData.id] : [];

  /** Only rows for this `farmers.id`, and only if that profile belongs to `farmerOwnerUserId`. */
  const fetchProducts = async (farmerId: string, farmerOwnerUserId: string, runId: number) => {
    if (!farmerId?.trim() || !farmerOwnerUserId?.trim()) {
      if (runId === fetchIdRef.current) setProducts([]);
      return;
    }

    const { data: ownerRow, error: ownerErr } = await supabase
      .from("farmers")
      .select("id")
      .eq("id", farmerId)
      .eq("user_id", farmerOwnerUserId)
      .maybeSingle();

    if (ownerErr && import.meta.env.DEV) console.error("FarmerDashboard fetchProducts owner check:", ownerErr);
    if (runId !== fetchIdRef.current) return;
    if (!ownerRow?.id) {
      setProducts([]);
      return;
    }

    const { data: rows, error } = await supabase
      .from("products")
      .select("id, farmer_id, name, category, price, quantity, unit, is_active, description, image_url")
      .eq("farmer_id", farmerId)
      .order("created_at", { ascending: false });

    if (error && import.meta.env.DEV) console.error("FarmerDashboard fetchProducts:", error);

    if (runId !== fetchIdRef.current) return;

    const scoped = (rows ?? []).filter((r) => (r as { farmer_id?: string }).farmer_id === farmerId);
    if (import.meta.env.DEV && scoped.length !== (rows ?? []).length) {
      console.warn("FarmerDashboard fetchProducts: dropped rows whose farmer_id did not match profile id");
    }

    const farmerProducts: Product[] = scoped.map((r) => {
      const { farmer_id: _fid, ...rest } = r as unknown as Product & { farmer_id: string };
      return rest as Product;
    });
    setProducts(farmerProducts);
  };

  const fetchFarmerOrderGroups = useCallback(async (farmerPkId: string, runId: number) => {
    const selAdv =
      "id, product_name, quantity, unit_price, order_id, orders!inner(id, status, total_amount, created_at, delivery_city, delivery_state, advance_paid)";
    const selPlain =
      "id, product_name, quantity, unit_price, order_id, orders!inner(id, status, total_amount, created_at, delivery_city, delivery_state)";

    let res: { data: unknown; error: { message?: string } | null } = (await supabase
      .from("order_items")
      .select(selAdv)
      .eq("farmer_id", farmerPkId)) as unknown as { data: unknown; error: { message?: string } | null };
    if (res.error) {
      const msg = (res.error.message || "").toLowerCase();
      if (msg.includes("advance_paid") && (msg.includes("column") || msg.includes("schema") || msg.includes("not found"))) {
        res = (await supabase
          .from("order_items")
          .select(selPlain)
          .eq("farmer_id", farmerPkId)) as unknown as { data: unknown; error: { message?: string } | null };
      }
    }
    if (runId !== fetchIdRef.current) return;
    if (res.error || !res.data) {
      if (import.meta.env.DEV && res.error) console.error("farmer orders:", res.error);
      setFarmerOrderGroups([]);
      return;
    }
    const byOrder = new Map<string, FarmerOrderGroup>();
    for (const row of res.data as unknown as {
      id: string;
      product_name: string;
      quantity: number;
      unit_price: number;
      orders: FarmerOrderSummary;
    }[]) {
      const o = row.orders;
      if (!o?.id) continue;
      let g = byOrder.get(o.id);
      if (!g) {
        g = {
          order: {
            id: o.id,
            status: o.status,
            total_amount: Number(o.total_amount),
            created_at: o.created_at,
            delivery_city: o.delivery_city,
            delivery_state: o.delivery_state,
            advance_paid: o.advance_paid,
          },
          myItems: [],
        };
        byOrder.set(o.id, g);
      }
      g.myItems.push({
        id: row.id,
        product_name: row.product_name,
        quantity: Number(row.quantity),
        unit_price: Number(row.unit_price),
      });
    }
    const list = Array.from(byOrder.values()).sort(
      (a, b) => new Date(b.order.created_at).getTime() - new Date(a.order.created_at).getTime()
    );
    setFarmerOrderGroups(list);
  }, []);

  const productsMissingPhoto = products.filter(p => !p.image_url || !p.image_url.trim()).length;
  const profileIncomplete = isPlaceholderFarmerProfile(farmerData);
  const farmerDisplayName =
    farmerData && !profileIncomplete ? farmerData.full_name.trim() : null;
  const hiGreetingName =
    farmerDisplayName || user?.email?.split("@")[0] || "there";

  const farmerDashRefresh =
    (location.state as FarmerDashboardLocationState | null)?.farmerDashRefresh ?? 0;

  useEffect(() => {
    if (authLoading) return;
    const runId = ++fetchIdRef.current;

    const checkFarmerAccess = async () => {
      if (!user) {
        navigate("/farmer-sign-in", { state: { from: "/farmer-dashboard" } });
        return;
      }

      setIsLoading(true);
      setFarmerData(null);
      setProducts([]);
      setFarmerOrderGroups([]);

      const { data: authData, error: authUserErr } = await supabase.auth.getUser();
      if (authUserErr && import.meta.env.DEV) console.warn("FarmerDashboard getUser:", authUserErr);
      const uid = authData.user?.id ?? user.id;

      const fetchFarmer = () =>
        supabase
          .from("farmers")
          .select("id, full_name, farmer_display_id, is_verified, address, contact_number")
          .eq("user_id", uid)
          .maybeSingle();

      let { data: farmer } = await fetchFarmer();

      if (!farmer) {
        await new Promise((r) => setTimeout(r, 600));
        farmer = (await fetchFarmer()).data ?? null;
      }

      if (!farmer) {
        const metaUser = authData.user ?? user;
        const metadata: Record<string, unknown> =
          ((metaUser as { user_metadata?: Record<string, unknown> }).user_metadata || {}) as Record<string, unknown>;
        // Do not copy auth signup display name into farmers.full_name — that caused stale "Bhakti" etc.
        // Real name and address come from Farmer Registration (step 1); phone hint from auth is OK.
        const insertPayload: Record<string, unknown> = {
          user_id: uid,
          full_name: "Seller",
          address: "Address not provided",
          contact_number: (metadata.phone || metadata.phone_number) as string | null,
          aadhar_number: "Pending",
          email: (metaUser as { email?: string }).email ?? null,
        };

        const { data: createdFarmer, error: createError } = await supabase
          .from("farmers")
          .insert(insertPayload as never)
          .select("id, full_name, farmer_display_id, is_verified, address, contact_number")
          .maybeSingle();

        if (!createError && createdFarmer) {
          farmer = createdFarmer;
        } else if (createError) {
          const msg = (createError.message || "").toLowerCase();
          const code = (createError as { code?: string }).code;
          if (msg.includes("duplicate") || msg.includes("unique") || code === "23505") {
            farmer = (await fetchFarmer()).data ?? null;
          }
        }
      }

      if (runId !== fetchIdRef.current) return;

      if (farmer) {
        setFarmerData(farmer);
        await fetchProducts(farmer.id, uid, runId);
        if (runId !== fetchIdRef.current) return;
        await fetchFarmerOrderGroups(farmer.id, runId);
      }

      if (runId === fetchIdRef.current) setIsLoading(false);
    };

    void checkFarmerAccess();
  }, [user?.id, authLoading, navigate, fetchFarmerOrderGroups, location.key, farmerDashRefresh]);

  // Stay in sync when farmer registration updates this account (same user, fresh row from DB).
  useEffect(() => {
    if (!user?.id) return;
    const uid = user.id;
    const channel = supabase
      .channel(`farmer-profile-${uid}`)
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "farmers", filter: `user_id=eq.${uid}` },
        async () => {
          const { data: row } = await supabase
            .from("farmers")
            .select("id, full_name, farmer_display_id, is_verified, address, contact_number")
            .eq("user_id", uid)
            .maybeSingle();
          if (!row) return;
          setFarmerData(row);
          const rid = fetchIdRef.current;
          await fetchProducts(row.id, uid, rid);
          if (rid !== fetchIdRef.current) return;
          await fetchFarmerOrderGroups(row.id, rid);
        }
      )
      .subscribe();
    return () => {
      void supabase.removeChannel(channel);
    };
  }, [user?.id, fetchFarmerOrderGroups]);

  // Refetch listings when this farmer's products change (e.g. added from registration on another device).
  useEffect(() => {
    if (!farmerData?.id || !user?.id) return;
    const fid = farmerData.id;
    const uid = user.id;
    const channel = supabase
      .channel(`farmer-products-${fid}`)
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "products", filter: `farmer_id=eq.${fid}` },
        () => {
          void fetchProducts(fid, uid, fetchIdRef.current);
        }
      )
      .subscribe();
    return () => {
      void supabase.removeChannel(channel);
    };
  }, [farmerData?.id, user?.id]);

  useEffect(() => {
    if (!farmerData?.id) return;
    const fid = farmerData.id;
    const channel = supabase
      .channel("farmer-dash-orders")
      .on("postgres_changes", { event: "*", schema: "public", table: "orders" }, () => {
        void fetchFarmerOrderGroups(fid, fetchIdRef.current);
      })
      .on("postgres_changes", { event: "*", schema: "public", table: "order_items" }, () => {
        void fetchFarmerOrderGroups(fid, fetchIdRef.current);
      })
      .subscribe();
    return () => {
      supabase.removeChannel(channel);
    };
  }, [farmerData?.id, fetchFarmerOrderGroups]);

  /**
   * `farmers.is_verified` defaults to false in the DB and nothing was updating it.
   * Treat "Verified" as: real profile (not placeholder) + at least one product + every listing has a photo.
   */
  useEffect(() => {
    if (!farmerData?.id || !user?.id) return;

    const qualifies =
      !profileIncomplete && products.length > 0 && productsMissingPhoto === 0;

    if (qualifies === farmerData.is_verified) return;

    let cancelled = false;
    void (async () => {
      const { error } = await supabase
        .from("farmers")
        .update({ is_verified: qualifies })
        .eq("id", farmerData.id)
        .eq("user_id", user.id);
      if (cancelled || error) {
        if (error && import.meta.env.DEV) console.warn("FarmerDashboard is_verified sync:", error);
        return;
      }
      setFarmerData((prev) => (prev ? { ...prev, is_verified: qualifies } : null));
    })();
    return () => {
      cancelled = true;
    };
  }, [
    farmerData?.id,
    farmerData?.is_verified,
    user?.id,
    profileIncomplete,
    products.length,
    productsMissingPhoto,
  ]);

  const openShipmentDialog = (orderId: string) => {
    setShipmentOrderId(orderId);
    setShipCarrier("");
    setShipTracking("");
    setShipUrl("");
    setShipStatus("booking");
    setShipSla("");
    setShipNote("");
    setCarrierLink(null);
    setShipmentOpen(true);
  };

  const notifyOrderEmails = async (orderId: string, event: "placed" | "confirmed" | "delivered") => {
    const { data, error } = await invokeEdgeFunction<{
      ok?: boolean;
      sent?: boolean;
      reason?: string;
      emailsSent?: string[];
      smsSent?: string[];
      emailsFailed?: string[];
    }>("send-order-emails", { orderId, event }, { bearer: "anon" });
    if (error) {
      toast.error(`Email/SMS not sent: ${error}`);
      return;
    }
    const emails = Array.isArray(data?.emailsSent) ? data!.emailsSent! : [];
    const sms = Array.isArray(data?.smsSent) ? data!.smsSent! : [];
    if (emails.length === 0 && sms.length === 0) {
      toast.warning(
        data?.reason ||
          "No email or SMS was sent. Check buyer/farmer emails in the database, redeploy send-order-emails, and Resend logs."
      );
    }
  };

  const submitShipment = async () => {
    if (!shipmentOrderId || !farmerData?.id) return;
    setShipSaving(true);
    try {
      const d = shipSla.trim() ? new Date(shipSla) : null;
      const slaIso = d && !isNaN(d.getTime()) ? d.toISOString() : null;
      const { error } = await supabase.rpc("farmer_upsert_order_shipment", {
        p_order_id: shipmentOrderId,
        p_carrier: shipCarrier.trim() || null,
        p_tracking_number: shipTracking.trim() || null,
        p_tracking_url: shipUrl.trim() || null,
        p_status: shipStatus,
        p_sla_promised_at: slaIso,
        p_last_note: shipNote.trim() || null,
      });
      if (error) throw error;
      // If migration 20260504193000 is applied, show a courier update link.
      const { data: shipRow } = await supabase
        .from("order_shipments")
        .select("carrier_update_token")
        .eq("order_id", shipmentOrderId)
        .maybeSingle();
      const token = (shipRow as { carrier_update_token?: string | null } | null)?.carrier_update_token ?? null;
      if (token) setCarrierLink(`${window.location.origin}/carrier-update/${token}`);

      if (String(shipStatus).toLowerCase() === "delivered") {
        await notifyOrderEmails(shipmentOrderId, "delivered");
      }
      toast.success("Courier & SLA saved. Buyer sees this on their timeline.");
      setShipmentOpen(false);
      await fetchFarmerOrderGroups(farmerData.id, fetchIdRef.current);
    } catch (e) {
      toast.error(
        e instanceof Error
          ? e.message
          : "Could not save tracking. Run DB migration 20260502160000 if this function is missing."
      );
    } finally {
      setShipSaving(false);
    }
  };

  const handleConfirmBuyerOrder = async (orderId: string) => {
    if (!farmerData?.id) return;
    setConfirmingOrderId(orderId);
    try {
      const { error } = await (supabase as unknown as { rpc: (fn: string, args: unknown) => Promise<{ error: unknown | null }> }).rpc(
        "farmer_confirm_order",
        { p_order_id: orderId }
      );
      if (error) throw error;
      toast.success("Order confirmed.");
      await notifyOrderEmails(orderId, "confirmed");
      await fetchFarmerOrderGroups(farmerData.id, fetchIdRef.current);
    } catch (e) {
      console.error(e);
      toast.error(e instanceof Error ? e.message : "Could not confirm order.");
    } finally {
      setConfirmingOrderId(null);
    }
  };

  const markOrderDeliveredNow = async (orderId: string) => {
    if (!farmerData?.id) return;
    setMarkDeliveredOrderId(orderId);
    try {
      // This RPC sets order status to delivered when p_status = 'delivered'
      const { error } = await supabase.rpc("farmer_upsert_order_shipment", {
        p_order_id: orderId,
        p_carrier: null,
        p_tracking_number: null,
        p_tracking_url: null,
        p_status: "delivered",
        p_sla_promised_at: null,
        p_last_note: "Delivered",
      });
      if (error) throw error;
      toast.success("Marked as delivered. Buyer will now see Delivered.");
      await notifyOrderEmails(orderId, "delivered");
      await fetchFarmerOrderGroups(farmerData.id, fetchIdRef.current);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Could not mark delivered.");
    } finally {
      setMarkDeliveredOrderId(null);
    }
  };

  const handleEditProduct = (product: Product) => {
    setEditingProduct({ ...product });
    setIsEditDialogOpen(true);
  };

  const handleSaveProduct = async () => {
    if (!editingProduct || !farmerData) return;

    setIsSaving(true);
    const { error } = await supabase
      .from("products")
      .update({
        name: editingProduct.name,
        category: editingProduct.category,
        price: editingProduct.price,
        quantity: editingProduct.quantity,
        unit: editingProduct.unit,
        description: editingProduct.description,
        is_active: editingProduct.is_active,
      })
      .eq("id", editingProduct.id)
      .eq("farmer_id", farmerData.id);

    setIsSaving(false);

    if (error) {
      toast.error("Failed to update product");
      return;
    }

    toast.success("Product updated successfully");
    setIsEditDialogOpen(false);
    if (user?.id) await fetchProducts(farmerData.id, user.id, fetchIdRef.current);
  };

  const handleDeleteProduct = async (productId: string) => {
    if (!farmerData) return;
    const { error } = await supabase
      .from("products")
      .delete()
      .eq("id", productId)
      .eq("farmer_id", farmerData.id);

    if (error) {
      toast.error("Failed to delete product");
      return;
    }

    toast.success("Product deleted successfully");
    setProducts(products.filter(p => p.id !== productId));
  };

  const handleToggleActive = async (product: Product) => {
    if (!farmerData) return;
    const { error } = await supabase
      .from("products")
      .update({ is_active: !product.is_active })
      .eq("id", product.id)
      .eq("farmer_id", farmerData.id);

    if (error) {
      toast.error("Failed to update product status");
      return;
    }

    setProducts(products.map(p => 
      p.id === product.id ? { ...p, is_active: !p.is_active } : p
    ));
    toast.success(`Product ${!product.is_active ? "activated" : "deactivated"}`);
  };

  if (authLoading || isLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <Loader2 className="w-8 h-8 animate-spin text-primary" />
      </div>
    );
  }

  const stepsComplete = [true, true, productsMissingPhoto === 0]; // Basic Details, GST/PAN, Product Photos
  const stepsAway = stepsComplete.filter(Boolean).length < 3 ? 3 - stepsComplete.filter(Boolean).length : 0;

  const renderDashboardContent = () => {
    if (activeSection === "dashboard") {
      return (
        <>
          {/* Seller profile summary card for this specific seller */}
          <div className="mb-4">
            <Card>
              <CardHeader className="pb-2 flex flex-row items-start justify-between gap-3">
                <div>
                  <CardTitle className="text-base">Farmer profile</CardTitle>
                  <p className="text-xs text-muted-foreground">
                    This dashboard shows details only for your account.
                  </p>
                </div>
                <div className="flex flex-col items-end gap-1 shrink-0 text-right max-w-[min(100%,16rem)]">
                  <Badge variant={farmerData?.is_verified ? "default" : "secondary"}>
                    {farmerData?.is_verified ? "Verified" : "Pending"}
                  </Badge>
                  {!farmerData?.is_verified &&
                    (profileIncomplete ? (
                      <p className="text-[10px] text-muted-foreground leading-snug">
                        Finish personal details on farmer registration (real name and address).
                      </p>
                    ) : products.length === 0 ? (
                      <p className="text-[10px] text-muted-foreground leading-snug">
                        Add at least one product, then add a photo to each listing.
                      </p>
                    ) : productsMissingPhoto > 0 ? (
                      <p className="text-[10px] text-muted-foreground leading-snug">
                        {productsMissingPhoto} listing(s) still need a photo — then this becomes Verified. No separate admin
                        step.
                      </p>
                    ) : null)}
                </div>
              </CardHeader>
              <CardContent className="pt-0 space-y-1.5 text-sm text-muted-foreground">
                {profileIncomplete && (
                  <div className="rounded-md border border-amber-500/40 bg-amber-500/10 dark:bg-amber-500/15 px-3 py-2 text-amber-900 dark:text-amber-100 text-sm mb-2">
                    <p className="font-medium text-foreground">Farmer name and address are not saved yet</p>
                    <p className="text-xs mt-1 opacity-90">
                      The word <strong>Seller</strong> is only a placeholder from when the dashboard created your profile. Your real name appears here after you submit{" "}
                      <strong>Personal details</strong> (step&nbsp;1) on farmer registration — use{" "}
                      <strong>Exit to farmer registration</strong> in the sidebar, fill your name and address, then tap{" "}
                      <strong>Continue to Product Details</strong>.
                    </p>
                    <Button
                      type="button"
                      size="sm"
                      variant="secondary"
                      className="mt-2"
                      onClick={() =>
                        navigate("/farmer-register", { state: { fromFarmerDashboardExit: true } })
                      }
                    >
                      Open farmer registration (personal details)
                    </Button>
                  </div>
                )}
                <p>
                  <span className="font-medium text-foreground">Farmer name (from registration):</span>{" "}
                  {profileIncomplete ? (
                    <span className="text-muted-foreground italic">Not saved yet — complete step 1 on registration</span>
                  ) : (
                    farmerDisplayName || "Not available"
                  )}
                </p>
                <p>
                  <span className="font-medium text-foreground">Farmer ID:</span>{" "}
                  {farmerData?.farmer_display_id || "Not generated"}
                </p>
                {farmerData?.address && (
                  <p>
                    <span className="font-medium text-foreground">Address:</span>{" "}
                    {farmerData.address}
                  </p>
                )}
                {farmerData?.contact_number && (
                  <p>
                    <span className="font-medium text-foreground">Contact:</span>{" "}
                    {farmerData.contact_number}
                  </p>
                )}
              </CardContent>
            </Card>
          </div>

          {user && (
            <div className="mb-4">
              <Card>
                <CardHeader className="pb-2">
                  <CardTitle className="text-base">Notifications</CardTitle>
                  <p className="text-xs text-muted-foreground">Order alerts for your seller account only.</p>
                </CardHeader>
                <CardContent>
                  <NotificationsPanel
                    userId={user.id}
                    audience="farmer"
                    compact
                    farmerProfileIds={farmerProfileIdsForNotifications}
                  />
                </CardContent>
              </Card>
            </div>
          )}

          {/* Promotional banner */}
          <div className="mb-6 rounded-lg overflow-hidden border border-border shadow-sm flex flex-col sm:flex-row">
            <div className="flex-1 bg-gradient-to-br from-violet-600 to-violet-800 px-4 py-4 relative overflow-hidden">
              <div className="absolute top-0 left-0 w-24 h-12 bg-emerald-400/30 rounded-br-full" aria-hidden />
              <p className="text-amber-300 text-sm font-medium">Limited Time Offer</p>
              <p className="text-white font-semibold mt-0.5">Get more visibility for your products</p>
              <p className="text-white/90 text-sm mt-1">+ Add product photos to become a Verified Seller</p>
            </div>
            <div className="flex-1 bg-gradient-to-br from-pink-500 to-rose-600 px-4 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <p className="text-white text-sm font-medium">
                  New buyers are looking for farm products in your area.
                </p>
                <p className="text-white/90 text-sm mt-0.5">Add details and photos to get more enquiries.</p>
              </div>
              <Button size="sm" className="bg-amber-500 hover:bg-amber-600 text-white shrink-0" asChild>
                <Link to="/farmer-register" state={{ addProductOnly: true }}>
                  Avail Offer
                </Link>
              </Button>
            </div>
          </div>

          {/* Complete your profile section */}
          <Card className="mb-6 overflow-hidden border-border shadow-sm">
            <CardContent className="p-6">
              <div className="flex flex-col lg:flex-row gap-8">
                <div className="flex flex-col sm:flex-row lg:flex-col gap-6 shrink-0">
                  <div className="flex items-center gap-4">
                    <div className="relative w-24 h-24 shrink-0">
                      <svg className="w-24 h-24 -rotate-90" viewBox="0 0 36 36">
                        <path className="text-muted/30" stroke="currentColor" strokeWidth="3" fill="none" d="M18 2.0845 a 15.9155 15.9155 0 0 1 0 31.831 a 15.9155 15.9155 0 0 1 0 -31.831" />
                        <path className="text-orange-500" stroke="currentColor" strokeWidth="3" strokeLinecap="round" fill="none" strokeDasharray={`${stepsComplete.filter(Boolean).length * (100 / 3)} 100`} d="M18 2.0845 a 15.9155 15.9155 0 0 1 0 31.831 a 15.9155 15.9155 0 0 1 0 -31.831" />
                      </svg>
                      <div className="absolute inset-0 flex flex-col items-center justify-center">
                        {stepsAway === 0 ? (
                          <CheckCircle2 className="w-8 h-8 text-green-600" />
                        ) : (
                          <>
                            <span className="text-lg font-bold text-foreground leading-tight">{stepsAway}</span>
                            <span className="text-[10px] font-medium text-muted-foreground uppercase tracking-wide">Step{stepsAway !== 1 ? "s" : ""} Away</span>
                          </>
                        )}
                      </div>
                    </div>
                  </div>
                </div>
                <div className="flex-1 min-w-0">
                  <div className="flex flex-wrap items-start justify-between gap-4 mb-4">
                    <h2 className="font-semibold text-foreground flex items-center gap-2">
                      Complete your profile to become a Verified Seller
                      {farmerData?.is_verified && <CheckCircle2 className="w-5 h-5 text-green-600 shrink-0" />}
                    </h2>
                    <ul className="flex flex-wrap items-center gap-4 text-sm text-muted-foreground">
                      <li className="flex items-center gap-1.5">
                        <ArrowUp className="w-4 h-4 text-primary" />
                        Higher listing on FarmFresh
                      </li>
                      <li className="flex items-center gap-1.5">
                        <Handshake className="w-4 h-4 text-primary" />
                        More buyer enquiries
                      </li>
                    </ul>
                  </div>
                  <div className="flex items-center gap-1 sm:gap-2 flex-wrap">
                    <div className="flex items-center gap-1.5">
                      <span className="w-6 h-6 rounded-full bg-green-600 flex items-center justify-center shrink-0">
                        <CheckCircle2 className="w-3.5 h-3.5 text-white" />
                      </span>
                      <span className="text-sm font-medium text-muted-foreground">Basic Details</span>
                    </div>
                    <span className="text-muted-foreground hidden sm:inline">→</span>
                    <div className="flex items-center gap-1.5">
                      <span className="w-6 h-6 rounded-full bg-green-600 flex items-center justify-center shrink-0">
                        <CheckCircle2 className="w-3.5 h-3.5 text-white" />
                      </span>
                      <span className="text-sm font-medium text-muted-foreground">Add GST/PAN</span>
                    </div>
                    <span className="text-muted-foreground hidden sm:inline">→</span>
                    <div className={`flex items-center gap-1.5 ${productsMissingPhoto > 0 ? "text-foreground" : ""}`}>
                      <span className={`w-6 h-6 rounded-full flex items-center justify-center shrink-0 text-xs font-semibold ${productsMissingPhoto > 0 ? "border-2 border-orange-500 bg-orange-500/10 text-orange-600 dark:text-orange-400" : "bg-green-600 text-white"}`}>
                        {productsMissingPhoto > 0 ? "3" : <CheckCircle2 className="w-3.5 h-3.5 text-white" />}
                      </span>
                      <span className="text-sm font-medium">Add Product Photos</span>
                    </div>
                  </div>
                  {productsMissingPhoto > 0 && (
                    <div className="mt-6">
                      <p className="text-sm font-medium text-destructive mb-3">
                        {productsMissingPhoto} product{productsMissingPhoto !== 1 ? "s" : ""} with missing photo
                      </p>
                      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                        {products.filter((p) => !p.image_url || !p.image_url.trim()).map((product) => (
                          <div key={product.id} className="border rounded-lg overflow-hidden bg-card hover:shadow-md transition-shadow">
                            <button type="button" className="w-full aspect-square bg-muted/50 flex flex-col items-center justify-center text-green-600 dark:text-green-500 hover:bg-muted/70 transition-colors cursor-pointer" onClick={() => handleEditProduct(product)}>
                              <span className="flex items-center gap-1 mb-2">
                                <Camera className="w-10 h-10" />
                                <Plus className="w-6 h-6" />
                              </span>
                              <span className="text-sm font-medium">Add Photo</span>
                            </button>
                            <div className="p-3 flex items-center justify-between gap-2 border-t">
                              <span className="font-medium text-sm truncate">{product.name}</span>
                              <Button variant="ghost" size="icon" className="h-8 w-8 shrink-0" onClick={() => handleEditProduct(product)}>
                                <Pencil className="w-4 h-4 text-muted-foreground" />
                              </Button>
                            </div>
                          </div>
                        ))}
                        <Link to="/farmer-register" state={{ addProductOnly: true }} className="border-2 border-dashed border-muted-foreground/30 rounded-lg flex flex-col items-center justify-center aspect-square bg-muted/20 hover:bg-muted/40 hover:border-primary/50 transition-colors min-h-[140px]">
                          <Plus className="w-10 h-10 text-muted-foreground mb-2" />
                          <span className="text-sm font-medium text-muted-foreground">Add Product</span>
                        </Link>
                      </div>
                    </div>
                  )}
                  <div className="mt-6">
                    {productsMissingPhoto === 0 && products.length > 0 && (
                      <p className="text-sm font-medium text-muted-foreground mb-3">Your products</p>
                    )}
                    {(productsMissingPhoto === 0 || products.some((p) => p.image_url?.trim())) && (
                      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
                        {products.filter((p) => p.image_url?.trim()).map((product) => (
                          <div key={product.id} className="border rounded-lg overflow-hidden bg-card hover:shadow-md transition-shadow">
                            <div className="aspect-square bg-muted/50 flex items-center justify-center relative group">
                              <img src={product.image_url!} alt={product.name} className="w-full h-full object-cover" />
                              <Button variant="secondary" size="icon" className="absolute top-2 right-2 opacity-0 group-hover:opacity-100 transition-opacity h-8 w-8" onClick={() => handleEditProduct(product)}>
                                <Pencil className="w-4 h-4" />
                              </Button>
                            </div>
                            <div className="p-3 flex items-center justify-between gap-2">
                              <span className="font-medium text-sm truncate">{product.name}</span>
                              <Button variant="ghost" size="icon" className="h-8 w-8 shrink-0" onClick={() => handleEditProduct(product)}>
                                <Pencil className="w-4 h-4 text-muted-foreground" />
                              </Button>
                            </div>
                          </div>
                        ))}
                        <Link to="/farmer-register" state={{ addProductOnly: true }} className="border-2 border-dashed border-muted-foreground/30 rounded-lg flex flex-col items-center justify-center aspect-square bg-muted/20 hover:bg-muted/40 hover:border-primary/50 transition-colors min-h-[140px]">
                          <Plus className="w-10 h-10 text-muted-foreground mb-2" />
                          <span className="text-sm font-medium text-muted-foreground">Add Product</span>
                        </Link>
                      </div>
                    )}
                    {products.length === 0 && (
                      <p className="text-sm text-muted-foreground">
                        Add your first product to get started.{" "}
                        <Link to="/farmer-register" state={{ addProductOnly: true }} className="text-primary hover:underline">
                          Add Product
                        </Link>
                      </p>
                    )}
                  </div>
                </div>
              </div>
            </CardContent>
          </Card>

          {/* Stats row */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <Card>
              <CardHeader className="flex flex-row items-center justify-between pb-2">
                <CardTitle className="text-sm font-medium text-muted-foreground">Total Products</CardTitle>
                <Package className="w-4 h-4 text-muted-foreground" />
              </CardHeader>
              <CardContent>
                <div className="text-2xl font-bold">{products.length}</div>
              </CardContent>
            </Card>
            <Card>
              <CardHeader className="flex flex-row items-center justify-between pb-2">
                <CardTitle className="text-sm font-medium text-muted-foreground">Active Listings</CardTitle>
                <TrendingUp className="w-4 h-4 text-muted-foreground" />
              </CardHeader>
              <CardContent>
                <div className="text-2xl font-bold">{products.filter(p => p.is_active).length}</div>
              </CardContent>
            </Card>
            <Card>
              <CardHeader className="flex flex-row items-center justify-between pb-2">
                <CardTitle className="text-sm font-medium text-muted-foreground">Account</CardTitle>
                <Users className="w-4 h-4 text-muted-foreground" />
              </CardHeader>
              <CardContent>
                <Badge variant={farmerData?.is_verified ? "default" : "secondary"}>
                  {farmerData?.is_verified ? "Verified" : "Pending"}
                </Badge>
              </CardContent>
            </Card>
          </div>

          {/* Full product list */}
          {products.length > 0 && (
            <Card className="mt-6">
              <CardHeader className="flex flex-row items-center justify-between">
                <CardTitle className="text-base">Manage Products</CardTitle>
              </CardHeader>
              <CardContent>
                <div className="space-y-3">
                  {products.map((product) => (
                    <div key={product.id} className="flex items-center justify-between p-3 border rounded-lg hover:bg-muted/50 transition-colors">
                      <div className="flex-1 min-w-0">
                        <h3 className="font-medium truncate">{product.name}</h3>
                        <p className="text-sm text-muted-foreground">{product.category} • ₹{product.price}/{product.unit}</p>
                      </div>
                      <div className="flex items-center gap-2">
                        <Badge variant={product.is_active ? "default" : "secondary"} className="cursor-pointer" onClick={() => handleToggleActive(product)}>
                          {product.is_active ? "Active" : "Inactive"}
                        </Badge>
                        <Button variant="outline" size="icon" onClick={() => handleEditProduct(product)}>
                          <Pencil className="w-4 h-4" />
                        </Button>
                        <AlertDialog>
                          <AlertDialogTrigger asChild>
                            <Button variant="outline" size="icon" className="text-destructive hover:text-destructive">
                              <Trash2 className="w-4 h-4" />
                            </Button>
                          </AlertDialogTrigger>
                          <AlertDialogContent>
                            <AlertDialogHeader>
                              <AlertDialogTitle>Delete Product</AlertDialogTitle>
                              <AlertDialogDescription>Are you sure you want to delete "{product.name}"?</AlertDialogDescription>
                            </AlertDialogHeader>
                            <AlertDialogFooter>
                              <AlertDialogCancel>Cancel</AlertDialogCancel>
                              <AlertDialogAction onClick={() => handleDeleteProduct(product.id)} className="bg-destructive text-destructive-foreground hover:bg-destructive/90">
                                Delete
                              </AlertDialogAction>
                            </AlertDialogFooter>
                          </AlertDialogContent>
                        </AlertDialog>
                      </div>
                    </div>
                  ))}
                </div>
              </CardContent>
            </Card>
          )}
        </>
      );
    }

    if (activeSection === "profile") {
      return (
        <Card>
          <CardHeader>
            <CardTitle>Farmer profile</CardTitle>
            {profileIncomplete && (
              <p className="text-sm text-amber-700 dark:text-amber-400">
                Complete <strong>Personal details</strong> on farmer registration to replace the placeholder name and address.
              </p>
            )}
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <Label>Farmer name (from registration)</Label>
                <Input
                  value={
                    profileIncomplete
                      ? "Not saved yet — use Edit profile below"
                      : farmerData?.full_name || ""
                  }
                  readOnly
                />
              </div>
              <div>
                <Label>Farmer ID</Label>
                <Input value={farmerData?.farmer_display_id || ""} readOnly />
              </div>
              <div className="md:col-span-2">
                <Label>Address</Label>
                <Textarea value={farmerData?.address || ""} readOnly rows={2} />
              </div>
              <div>
                <Label>Contact Number</Label>
                <Input value={farmerData?.contact_number || ""} readOnly />
              </div>
              <div>
                <Label>Verification Status</Label>
                <div className="mt-2">
                  <Badge variant={farmerData?.is_verified ? "default" : "secondary"}>
                    {farmerData?.is_verified ? "Verified" : "Pending Verification"}
                  </Badge>
                </div>
              </div>
            </div>
            <Button
              type="button"
              onClick={() =>
                navigate("/farmer-register", { state: { fromFarmerDashboardExit: true } })
              }
            >
              Edit profile (farmer registration)
            </Button>
          </CardContent>
        </Card>
      );
    }

    if (activeSection === "products") {
      return (
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <CardTitle>My Products</CardTitle>
            <Button asChild>
              <Link to="/farmer-register" state={{ addProductOnly: true }}>
                <Plus className="w-4 h-4 mr-2" /> Add Product
              </Link>
            </Button>
          </div>
          {products.length === 0 ? (
            <Card>
              <CardContent className="text-center py-8">
                <Package className="w-12 h-12 text-muted-foreground mx-auto mb-4" />
                <p className="text-muted-foreground mb-4">You haven't added any products yet.</p>
                <Button asChild>
                  <Link to="/farmer-register" state={{ addProductOnly: true }}>
                    Add Your First Product
                  </Link>
                </Button>
              </CardContent>
            </Card>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {products.map((product) => (
                <Card key={product.id}>
                  <CardHeader>
                    <CardTitle className="text-base">{product.name}</CardTitle>
                  </CardHeader>
                  <CardContent>
                    <p className="text-sm text-muted-foreground mb-2">{product.category}</p>
                    <p className="font-semibold mb-4">₹{product.price}/{product.unit}</p>
                    <div className="flex gap-2">
                      <Button variant="outline" size="sm" onClick={() => handleEditProduct(product)}>
                        <Pencil className="w-4 h-4 mr-2" /> Edit
                      </Button>
                      <Badge variant={product.is_active ? "default" : "secondary"} className="cursor-pointer" onClick={() => handleToggleActive(product)}>
                        {product.is_active ? "Active" : "Inactive"}
                      </Badge>
                    </div>
                  </CardContent>
                </Card>
              ))}
            </div>
          )}
        </div>
      );
    }

    if (activeSection === "photos-docs") {
      return (
        <Card>
          <CardHeader>
            <CardTitle>Photos & Documents</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="space-y-4">
              <div className="border-2 border-dashed rounded-lg p-8 text-center">
                <Cloud className="w-12 h-12 text-muted-foreground mx-auto mb-4" />
                <p className="text-muted-foreground mb-4">Upload product photos and documents</p>
                <Button>
                  <Camera className="w-4 h-4 mr-2" /> Upload Photos
                </Button>
              </div>
              {products.filter(p => p.image_url).length > 0 && (
                <div>
                  <h3 className="font-semibold mb-3">Product Photos</h3>
                  <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                    {products.filter(p => p.image_url).map((product) => (
                      <div key={product.id} className="border rounded-lg overflow-hidden">
                        <img src={product.image_url!} alt={product.name} className="w-full aspect-square object-cover" />
                        <p className="p-2 text-xs truncate">{product.name}</p>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </CardContent>
        </Card>
      );
    }

    if (activeSection === "buyer-tools") {
      return (
        <div className="space-y-6">
          <Card>
            <CardHeader>
              <CardTitle>Buyer orders (your sales)</CardTitle>
              <p className="text-sm text-muted-foreground">
                Confirm after you verify payment. Buyers see Successful only after you confirm.
              </p>
            </CardHeader>
            <CardContent className="space-y-4">
              {farmerOrderGroups.length === 0 ? (
                <p className="text-sm text-muted-foreground py-6 text-center">No orders yet for your listings.</p>
              ) : (
                farmerOrderGroups.map(({ order, myItems }) => {
                  const pending = order.status?.toLowerCase() === "pending";
                  const delivered = order.status?.toLowerCase() === "delivered";
                  const cancelled = order.status?.toLowerCase() === "cancelled";
                  const subtotal = myItems.reduce((s, i) => s + i.unit_price * i.quantity, 0);
                  return (
                    <div key={order.id} className="border rounded-lg p-4 space-y-3">
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <div>
                          <p className="font-medium text-sm">
                            Order #{order.id.slice(0, 8)}… · {formatOrderStatusLabel(order.status)}
                          </p>
                          <p className="text-xs text-muted-foreground">
                            {new Date(order.created_at).toLocaleString()} · {order.delivery_city}, {order.delivery_state}
                          </p>
                          {order.advance_paid === true && (
                            <p className="text-xs text-amber-700 dark:text-amber-300 mt-1">Advance paid — confirm when ready.</p>
                          )}
                        </div>
                        <Badge variant={pending ? "secondary" : "default"}>{formatOrderStatusLabel(order.status)}</Badge>
                      </div>
                      <ul className="text-sm space-y-1 border-t pt-3">
                        {myItems.map((it) => (
                          <li key={it.id} className="flex justify-between gap-2">
                            <span className="truncate">{it.product_name} × {it.quantity}</span>
                            <span className="shrink-0">₹{(it.unit_price * it.quantity).toFixed(2)}</span>
                          </li>
                        ))}
                      </ul>
                      <p className="text-xs text-muted-foreground">
                        Your lines: ₹{subtotal.toFixed(2)} · Order total ₹{Number(order.total_amount).toFixed(2)}
                      </p>
                      <div className="flex flex-wrap gap-2">
                        {pending && (
                          <Button
                            size="sm"
                            disabled={!!confirmingOrderId}
                            onClick={() => handleConfirmBuyerOrder(order.id)}
                          >
                            {confirmingOrderId === order.id ? <Loader2 className="w-4 h-4 animate-spin" /> : "Confirm order"}
                          </Button>
                        )}
                        {!pending && !cancelled && (
                          <Button type="button" variant="outline" size="sm" onClick={() => openShipmentDialog(order.id)}>
                            <Truck className="w-4 h-4 mr-2" />
                            Courier &amp; SLA
                          </Button>
                        )}
                        {!delivered && !cancelled && (
                          <AlertDialog>
                            <AlertDialogTrigger asChild>
                              <Button type="button" size="sm" variant="secondary" disabled={markDeliveredOrderId === order.id}>
                                {markDeliveredOrderId === order.id ? <Loader2 className="w-4 h-4 animate-spin" /> : "Mark delivered"}
                              </Button>
                            </AlertDialogTrigger>
                            <AlertDialogContent>
                              <AlertDialogHeader>
                                <AlertDialogTitle>Mark this order as delivered?</AlertDialogTitle>
                                <AlertDialogDescription>
                                  This will immediately show <strong>Delivered</strong> to the buyer, like Amazon tracking.
                                </AlertDialogDescription>
                              </AlertDialogHeader>
                              <AlertDialogFooter>
                                <AlertDialogCancel>Cancel</AlertDialogCancel>
                                <AlertDialogAction onClick={() => void markOrderDeliveredNow(order.id)}>
                                  Yes, mark delivered
                                </AlertDialogAction>
                              </AlertDialogFooter>
                            </AlertDialogContent>
                          </AlertDialog>
                        )}
                      </div>
                    </div>
                  );
                })
              )}
            </CardContent>
          </Card>
          <Card>
            <CardHeader>
              <CardTitle>Buyer Tools</CardTitle>
              <Badge variant="secondary" className="w-fit">New</Badge>
            </CardHeader>
            <CardContent>
              <div className="space-y-4">
                <div className="p-4 border rounded-lg">
                  <h3 className="font-semibold mb-2">Product Search</h3>
                  <p className="text-sm text-muted-foreground mb-3">Search for products you want to buy</p>
                  <Button variant="outline" onClick={() => navigate("/products")}>Browse Products</Button>
                </div>
                <div className="p-4 border rounded-lg">
                  <h3 className="font-semibold mb-2">Price Comparison</h3>
                  <p className="text-sm text-muted-foreground mb-3">Compare prices from different sellers</p>
                  <Button variant="outline">Compare Prices</Button>
                </div>
              </div>
            </CardContent>
          </Card>
        </div>
      );
    }

    if (activeSection === "settings") {
      return (
        <Card>
          <CardHeader>
            <CardTitle>Settings</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <div>
              <Label>Email Notifications</Label>
              <p className="text-sm text-muted-foreground mb-2">Receive email updates about your products and leads</p>
              <div className="flex items-center justify-between gap-3">
                <p className="text-sm text-muted-foreground">
                  Status:{" "}
                  <span className="font-medium text-foreground">
                    {emailUpdatesEnabled ? "Enabled" : "Disabled"}
                  </span>
                </p>
                <Button variant="outline" onClick={() => setNotifDialogOpen(true)}>Configure</Button>
              </div>
            </div>
            <div>
              <Label>Account Security</Label>
              <p className="text-sm text-muted-foreground mb-2">Manage your password and security settings</p>
              <Button variant="outline" onClick={() => setSecurityDialogOpen(true)}>Security Settings</Button>
            </div>
            <div>
              <Label>Privacy</Label>
              <p className="text-sm text-muted-foreground mb-2">Control what information is visible to buyers</p>
              <div className="flex items-center justify-between gap-3">
                <p className="text-sm text-muted-foreground">
                  Phone:{" "}
                  <span className="font-medium text-foreground">
                    {showPhoneToBuyers ? "Visible" : "Hidden"}
                  </span>{" "}
                  · Address:{" "}
                  <span className="font-medium text-foreground">
                    {showAddressToBuyers ? "Visible" : "Hidden"}
                  </span>
                </p>
                <Button variant="outline" onClick={() => setPrivacyDialogOpen(true)}>Privacy Settings</Button>
              </div>
            </div>
          </CardContent>
        </Card>
      );
    }

    if (activeSection === "help") {
      return (
        <Card>
          <CardHeader>
            <CardTitle>Help & Support</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="p-4 border rounded-lg">
              <h3 className="font-semibold mb-2">Getting Started</h3>
              <p className="text-sm text-muted-foreground">Learn how to add products and manage your seller account</p>
            </div>
            <div className="p-4 border rounded-lg">
              <h3 className="font-semibold mb-2">FAQs</h3>
              <p className="text-sm text-muted-foreground">Find answers to common questions</p>
            </div>
            <div className="p-4 border rounded-lg">
              <h3 className="font-semibold mb-2">Contact Support</h3>
              <p className="text-sm text-muted-foreground mb-3">Need help? Reach out to our support team</p>
              <Button>Contact Us</Button>
            </div>
          </CardContent>
        </Card>
      );
    }

    return null;
  };

  return (
    <div className="min-h-screen flex flex-col bg-background">
      <Navbar />

      {/* Seller dashboard bar - IndiaMART-style: search + right links + Hi [Name] */}
      <div className="border-b border-border bg-background/95 backdrop-blur supports-[backdrop-filter]:bg-background/60 pt-16">
        <div className="container mx-auto px-4">
          <div className="flex flex-wrap items-center justify-between gap-3 py-3">
            <div className="flex items-center gap-3 min-w-0 flex-1">
              <span className="text-sm font-medium text-muted-foreground hidden sm:inline">Seller Dashboard</span>
              <form onSubmit={(e) => { e.preventDefault(); navigate("/products"); }} className="flex flex-1 max-w-md">
                <Input
                  type="text"
                  placeholder="Enter product / service to search"
                  className="h-9 rounded-r-none border-r-0"
                  onKeyDown={(e) => e.key === "Enter" && navigate("/products")}
                />
                <Button type="submit" size="sm" className="h-9 rounded-l-none px-3 bg-primary hover:bg-primary/90">
                  <Search className="w-4 h-4" />
                </Button>
              </form>
            </div>
            <div className="flex items-center gap-4 text-sm">
              <Link to="/farmer-dashboard" className="text-muted-foreground hover:text-foreground flex items-center gap-1.5">
                <Package className="w-4 h-4" /> Products
              </Link>
              <Link to="/#help" className="text-muted-foreground hover:text-foreground flex items-center gap-1.5">
                <HelpCircle className="w-4 h-4" /> Help
              </Link>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                className="h-8 px-2 text-muted-foreground hover:text-foreground gap-1.5"
                onClick={() =>
                  navigate("/farmer-register", { state: { fromFarmerDashboardExit: true } })
                }
              >
                <LogOut className="w-4 h-4" />
                Exit
              </Button>
              <span
                className="font-medium text-foreground flex flex-col items-end sm:items-center sm:flex-row sm:gap-2 gap-0.5 max-w-[min(18rem,55vw)] text-right"
                title={
                  farmerDisplayName
                    ? `${farmerDisplayName} (${user?.email ?? "logged in"})`
                    : user?.email
                      ? `Complete registration to set your farmer name (${user.email})`
                      : undefined
                }
              >
                <span className="truncate">
                  Hi, {hiGreetingName}
                  {profileIncomplete && (
                    <span className="text-xs font-normal text-muted-foreground block sm:inline sm:ml-1">
                      — add your farmer name in registration
                    </span>
                  )}
                </span>
                {user?.email && !profileIncomplete && (
                  <span className="text-xs font-normal text-muted-foreground truncate max-w-full hidden sm:inline">
                    ({user.email})
                  </span>
                )}
              </span>
            </div>
          </div>
        </div>
      </div>

      <div className="flex flex-1">
        <aside className="w-56 shrink-0 border-r border-border bg-slate-100 dark:bg-slate-900/50 py-4 hidden md:block">
          <nav className="px-2 space-y-0.5">
            <button
              onClick={() => setActiveSection("dashboard")}
              className={`w-full flex items-center justify-between gap-2 px-3 py-2.5 rounded-md font-medium relative ${
                activeSection === "dashboard" 
                  ? "bg-primary text-primary-foreground" 
                  : "text-muted-foreground hover:bg-muted hover:text-foreground"
              }`}
            >
              <span className="flex items-center gap-3">
                <LayoutDashboard className="w-4 h-4" /> Dashboard
              </span>
              {activeSection === "dashboard" && <ChevronRight className="w-4 h-4 opacity-80" />}
            </button>
            <button
              onClick={() => setActiveSection("profile")}
              className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-md ${
                activeSection === "profile" 
                  ? "bg-primary text-primary-foreground font-medium" 
                  : "text-muted-foreground hover:bg-muted hover:text-foreground"
              }`}
            >
              <Package className="w-4 h-4" /> Profile
            </button>
            <button
              onClick={() => setActiveSection("products")}
              className={`w-full flex items-center justify-between gap-2 px-3 py-2.5 rounded-md ${
                activeSection === "products" 
                  ? "bg-primary text-primary-foreground font-medium" 
                  : "text-muted-foreground hover:bg-muted hover:text-foreground"
              }`}
            >
              <span className="flex items-center gap-3">
                <Package className="w-4 h-4" /> Products
              </span>
              {productsMissingPhoto > 0 && (
                <span className="w-2 h-2 rounded-full bg-amber-500 shrink-0" aria-hidden />
              )}
            </button>
            <button
              onClick={() => setActiveSection("photos-docs")}
              className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-md ${
                activeSection === "photos-docs" 
                  ? "bg-primary text-primary-foreground font-medium" 
                  : "text-muted-foreground hover:bg-muted hover:text-foreground"
              }`}
            >
              <Cloud className="w-4 h-4" /> Photos & Docs
            </button>
            <button
              onClick={() => setActiveSection("buyer-tools")}
              className={`w-full flex items-center justify-between gap-2 px-3 py-2.5 rounded-md ${
                activeSection === "buyer-tools" 
                  ? "bg-primary text-primary-foreground font-medium" 
                  : "text-muted-foreground hover:bg-muted hover:text-foreground"
              }`}
            >
              <span className="flex items-center gap-3">
                <ShoppingCart className="w-4 h-4" /> Add your sales
              </span>
              <Badge variant="secondary" className="text-[10px] px-1.5 py-0 bg-amber-500/20 text-amber-700 dark:text-amber-400 border-0">New</Badge>
            </button>
            <button
              onClick={() => setActiveSection("settings")}
              className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-md ${
                activeSection === "settings" 
                  ? "bg-primary text-primary-foreground font-medium" 
                  : "text-muted-foreground hover:bg-muted hover:text-foreground"
              }`}
            >
              <Settings className="w-4 h-4" /> Settings
            </button>
            <button
              onClick={() => setActiveSection("help")}
              className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-md ${
                activeSection === "help" 
                  ? "bg-primary text-primary-foreground font-medium" 
                  : "text-muted-foreground hover:bg-muted hover:text-foreground"
              }`}
            >
              <HelpCircle className="w-4 h-4" /> Help
            </button>
            <div className="mt-4 pt-3 mx-2 border-t border-border">
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="w-full justify-start gap-3 text-muted-foreground border-border"
                onClick={() =>
                  navigate("/farmer-register", { state: { fromFarmerDashboardExit: true } })
                }
              >
                <LogOut className="w-4 h-4 shrink-0" />
                Exit to farmer registration
              </Button>
            </div>
          </nav>
        </aside>

        <main className="flex-1 container mx-auto px-4 py-6">
          {renderDashboardContent()}
        </main>
      </div>

      <Dialog open={shipmentOpen} onOpenChange={setShipmentOpen}>
        <DialogContent className="max-w-md max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Courier &amp; delivery SLA</DialogTitle>
          </DialogHeader>
          <p className="text-xs text-muted-foreground">
            Integrate any partner (Delhivery, Blue Dart, Shiprocket, etc.) — enter tracking manually or paste the carrier tracking URL.
          </p>
          <div className="space-y-3 py-2">
            <div>
              <Label>Carrier name</Label>
              <Input value={shipCarrier} onChange={(e) => setShipCarrier(e.target.value)} placeholder="e.g. Delhivery" className="mt-1" />
            </div>
            <div>
              <Label>Tracking / AWB number</Label>
              <Input value={shipTracking} onChange={(e) => setShipTracking(e.target.value)} className="mt-1" />
            </div>
            <div>
              <Label>Tracking URL (optional)</Label>
              <Input value={shipUrl} onChange={(e) => setShipUrl(e.target.value)} placeholder="https://..." className="mt-1" />
            </div>
            <div>
              <Label>Shipment status</Label>
              <select
                className="mt-1 flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
                value={shipStatus}
                onChange={(e) => setShipStatus(e.target.value)}
              >
                <option value="booking">Booking</option>
                <option value="picked_up">Picked up</option>
                <option value="in_transit">In transit</option>
                <option value="out_for_delivery">Out for delivery</option>
                <option value="delivered">Delivered</option>
                <option value="exception">Exception / delay</option>
              </select>
            </div>
            <div>
              <Label>SLA — promised delivery (local time)</Label>
              <Input type="datetime-local" value={shipSla} onChange={(e) => setShipSla(e.target.value)} className="mt-1" />
            </div>
            <div>
              <Label>Note to buyer</Label>
              <Textarea value={shipNote} onChange={(e) => setShipNote(e.target.value)} placeholder="Hub scan, delay reason…" className="mt-1" rows={2} />
            </div>
            {carrierLink ? (
              <div className="rounded-lg border border-border bg-muted/20 p-3 text-sm space-y-2">
                <p className="text-muted-foreground">
                  Share this link with the courier to update shipment status (no login required).
                </p>
                <Input value={carrierLink} readOnly />
                <div className="flex justify-end">
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={async () => {
                      try {
                        await navigator.clipboard.writeText(carrierLink);
                        toast.success("Carrier link copied.");
                      } catch {
                        toast.error("Could not copy. Please copy manually.");
                      }
                    }}
                  >
                    Copy link
                  </Button>
                </div>
              </div>
            ) : null}
          </div>
          <DialogFooter className="gap-2 sm:gap-0">
            <Button variant="outline" type="button" onClick={() => setShipmentOpen(false)}>
              Cancel
            </Button>
            <Button type="button" disabled={shipSaving} onClick={() => void submitShipment()}>
              {shipSaving ? <Loader2 className="w-4 h-4 animate-spin" /> : "Save"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Edit Product Dialog */}
      <Dialog open={isEditDialogOpen} onOpenChange={setIsEditDialogOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Edit Product</DialogTitle>
          </DialogHeader>
          {editingProduct && (
            <div className="space-y-4">
              <div className="space-y-2">
                <Label htmlFor="edit-name">Product Name</Label>
                <Input
                  id="edit-name"
                  value={editingProduct.name}
                  onChange={(e) => setEditingProduct({ ...editingProduct, name: e.target.value })}
                />
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-2">
                  <Label htmlFor="edit-category">Category</Label>
                  <Input
                    id="edit-category"
                    value={editingProduct.category}
                    onChange={(e) => setEditingProduct({ ...editingProduct, category: e.target.value })}
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="edit-price">Price (₹)</Label>
                  <Input
                    id="edit-price"
                    type="number"
                    value={editingProduct.price}
                    onChange={(e) => setEditingProduct({ ...editingProduct, price: Number(e.target.value) })}
                  />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-2">
                  <Label htmlFor="edit-quantity">Quantity</Label>
                  <Input
                    id="edit-quantity"
                    value={editingProduct.quantity}
                    onChange={(e) => setEditingProduct({ ...editingProduct, quantity: e.target.value })}
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="edit-unit">Unit</Label>
                  <Input
                    id="edit-unit"
                    value={editingProduct.unit}
                    onChange={(e) => setEditingProduct({ ...editingProduct, unit: e.target.value })}
                  />
                </div>
              </div>
              <div className="space-y-2">
                <Label htmlFor="edit-description">Description</Label>
                <Textarea
                  id="edit-description"
                  value={editingProduct.description || ""}
                  onChange={(e) => setEditingProduct({ ...editingProduct, description: e.target.value })}
                  rows={3}
                />
              </div>
            </div>
          )}
          <DialogFooter>
            <Button variant="outline" onClick={() => setIsEditDialogOpen(false)}>
              Cancel
            </Button>
            <Button variant="hero" onClick={handleSaveProduct} disabled={isSaving}>
              {isSaving ? <Loader2 className="w-4 h-4 animate-spin" /> : "Save Changes"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Footer />

      <Dialog open={notifDialogOpen} onOpenChange={setNotifDialogOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Email notifications</DialogTitle>
          </DialogHeader>
          <div className="space-y-4">
            <div className="flex items-start gap-3">
              <Checkbox
                id="email_updates"
                checked={emailUpdatesEnabled}
                onCheckedChange={(v) => setEmailUpdatesEnabled(v === true)}
              />
              <div className="space-y-1">
                <Label htmlFor="email_updates">Enable email updates</Label>
                <p className="text-sm text-muted-foreground">
                  When enabled, FarmFresh can send you product and lead updates to your registered email (if available).
                </p>
              </div>
            </div>
          </div>
          <DialogFooter>
            <Button
              variant="secondary"
              onClick={() => setNotifDialogOpen(false)}
              type="button"
            >
              Close
            </Button>
            <Button
              type="button"
              onClick={() => {
                localStorage.setItem(settingsKey("email_updates"), String(emailUpdatesEnabled));
                toast.success("Notification preferences saved.");
                setNotifDialogOpen(false);
              }}
            >
              Save
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={securityDialogOpen} onOpenChange={setSecurityDialogOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Account security</DialogTitle>
          </DialogHeader>
          <div className="space-y-3">
            <div className="space-y-1">
              <Label>Signed-in email</Label>
              <Input value={user?.email ?? "No email on this login"} readOnly />
              <p className="text-sm text-muted-foreground">
                Use password reset if you want to set/change a password for this account.
              </p>
            </div>
          </div>
          <DialogFooter>
            <Button variant="secondary" type="button" onClick={() => setSecurityDialogOpen(false)}>
              Close
            </Button>
            <Button
              type="button"
              disabled={!user?.email || securityBusy}
              onClick={async () => {
                if (!user?.email) {
                  toast.error("No email found for this account.");
                  return;
                }
                setSecurityBusy(true);
                const { error } = await supabase.auth.resetPasswordForEmail(user.email, {
                  redirectTo: `${window.location.origin}/`,
                });
                setSecurityBusy(false);
                if (error) {
                  toast.error(error.message || "Failed to send reset email.");
                  return;
                }
                toast.success("Password reset email sent. Check your inbox.");
              }}
            >
              {securityBusy ? <Loader2 className="w-4 h-4 animate-spin" /> : "Send password reset email"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={privacyDialogOpen} onOpenChange={setPrivacyDialogOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Privacy settings</DialogTitle>
          </DialogHeader>
          <div className="space-y-4">
            <div className="flex items-start gap-3">
              <Checkbox
                id="privacy_phone"
                checked={showPhoneToBuyers}
                onCheckedChange={(v) => setShowPhoneToBuyers(v === true)}
              />
              <div className="space-y-1">
                <Label htmlFor="privacy_phone">Show phone number to buyers</Label>
                <p className="text-sm text-muted-foreground">
                  If disabled, buyers won’t see your phone number on your listings.
                </p>
              </div>
            </div>
            <div className="flex items-start gap-3">
              <Checkbox
                id="privacy_address"
                checked={showAddressToBuyers}
                onCheckedChange={(v) => setShowAddressToBuyers(v === true)}
              />
              <div className="space-y-1">
                <Label htmlFor="privacy_address">Show address/city to buyers</Label>
                <p className="text-sm text-muted-foreground">
                  If disabled, buyers will see only limited location details.
                </p>
              </div>
            </div>
          </div>
          <DialogFooter>
            <Button variant="secondary" type="button" onClick={() => setPrivacyDialogOpen(false)}>
              Close
            </Button>
            <Button
              type="button"
              onClick={() => {
                localStorage.setItem(settingsKey("privacy_show_phone"), String(showPhoneToBuyers));
                localStorage.setItem(settingsKey("privacy_show_address"), String(showAddressToBuyers));
                toast.success("Privacy settings saved.");
                setPrivacyDialogOpen(false);
              }}
            >
              Save
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
};

export default FarmerDashboard;
