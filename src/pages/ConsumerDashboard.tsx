import { useEffect, useState, useCallback } from "react";
import { useNavigate, useLocation, Link } from "react-router-dom";
import { useAuth } from "@/hooks/useAuth";
import { supabase } from "@/integrations/supabase/client";
import DashboardLayout from "@/components/DashboardLayout";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { Loader2, Crown, MapPin, Search, Heart, Package, RotateCcw, Trash2, FileText } from "lucide-react";
import { OrderTimeline } from "@/components/OrderTimeline";
import { OrderInvoiceView } from "@/components/OrderInvoiceView";
import noProductImage from "@/assets/no-product-image.svg";
import { INDIAN_CITIES } from "@/data/indianLocations";
import DeliverToLocation from "@/components/DeliverToLocation";
import NotificationsPanel from "@/components/NotificationsPanel";
import { toast } from "sonner";
import { formatUnknownError } from "@/lib/formatUnknownError";

interface ConsumerData {
  id: string;
  full_name: string;
  email: string;
  phone: string | null;
}

interface PrimeMembership {
  id: string;
  farmer_id: string;
  consumer_id: string;
  purchased_at: string;
  purchase_deadline: string;
  is_refunded: boolean;
  farmer_name: string;
  farmer_display_id: string;
  farmer_location?: string;
}

interface ConsumerOrder {
  id: string;
  status: string;
  total_amount: number;
  created_at: string;
  delivery_city: string;
  delivery_state: string;
  delivery_address?: string;
  delivery_pincode?: string;
  advance_paid?: boolean;
}

type OrderShipmentRow = {
  order_id: string;
  carrier?: string | null;
  tracking_number?: string | null;
  tracking_url?: string | null;
  status?: string | null;
  sla_promised_at?: string | null;
  last_note?: string | null;
};

interface ConsumerOrderItem {
  id: string;
  order_id: string;
  product_id: string;
  product_name: string;
  quantity: number;
  unit_price: number;
  farmer_id: string;
}

type RefundStatus = "pending" | "approved" | "rejected" | "processed";
interface RefundRequest {
  id: string;
  order_item_id: string;
  status: RefundStatus;
  reason: string;
  created_at: string;
}

interface FavoriteProduct {
  favoriteId: string;
  productId: string;
  name: string;
  price: number;
  unit: string;
  imageUrl: string | null;
  savedAt: string;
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

function formatRefundStatusLabel(status: RefundStatus): string {
  if (status === "pending") return "Refund requested";
  if (status === "approved") return "Refund approved";
  if (status === "rejected") return "Refund rejected";
  if (status === "processed") return "Refund processed";
  return status;
}

const LOCATION_OPTIONS = [
  { value: "__all__", label: "Select city" },
  ...INDIAN_CITIES.map((c) => ({ value: c.label, label: c.label })),
];

const REFUND_REASON_OPTIONS = [
  "Wrong item delivered",
  "Damaged product",
  "Quality not as expected",
  "Not delivered",
  "Other",
];

const ConsumerDashboard = () => {
  const navigate = useNavigate();
  const location = useLocation();
  const { user, loading: authLoading } = useAuth();
  const section = location.pathname === "/consumer-dashboard/messages" ? "messages" : location.pathname === "/consumer-dashboard/profile" ? "profile" : "dashboard";
  const [consumerData, setConsumerData] = useState<ConsumerData | null>(null);
  const [primeMemberships, setPrimeMemberships] = useState<PrimeMembership[]>([]);
  const [orders, setOrders] = useState<ConsumerOrder[]>([]);
  const [orderItemsByOrderId, setOrderItemsByOrderId] = useState<Record<string, ConsumerOrderItem[]>>({});
  const [refundsByOrderItemId, setRefundsByOrderItemId] = useState<Record<string, RefundRequest>>({});
  const [isLoading, setIsLoading] = useState(true);
  const [fetchError, setFetchError] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState("");
  const [locationValue, setLocationValue] = useState(LOCATION_OPTIONS[0].value);
  const [refundDialogOpen, setRefundDialogOpen] = useState(false);
  const [refundForItem, setRefundForItem] = useState<ConsumerOrderItem | null>(null);
  const [refundReason, setRefundReason] = useState("");
  const [refundSubmitting, setRefundSubmitting] = useState(false);
  const [favorites, setFavorites] = useState<FavoriteProduct[]>([]);
  const [removingFavoriteId, setRemovingFavoriteId] = useState<string | null>(null);
  const [shipmentsByOrderId, setShipmentsByOrderId] = useState<Record<string, OrderShipmentRow>>({});
  const [invoiceOpen, setInvoiceOpen] = useState(false);
  const [invoiceCtx, setInvoiceCtx] = useState<{
    order: ConsumerOrder;
    lines: ConsumerOrderItem[];
    seller: { full_name: string; gst_number: string | null; address: string | null };
  } | null>(null);

  const fetchConsumerData = useCallback(async () => {
    if (!user) return;

    setFetchError(null);
    setIsLoading(true);

    let { data: profile } = await supabase
      .from("profiles")
      .select("id, full_name, email, phone")
      .eq("user_id", user.id)
      .maybeSingle();

    // If no profile (e.g. legacy user or trigger missed), upsert from auth user so DB stays in sync
    if (!profile) {
      await supabase.from("profiles").upsert(
        {
          user_id: user.id,
          full_name: user.user_metadata?.full_name ?? user.email?.split("@")[0] ?? "User",
          email: user.email ?? null,
          phone: user.phone ?? user.user_metadata?.phone ?? null,
          updated_at: new Date().toISOString(),
        },
        { onConflict: "user_id" }
      );
      const { data: created } = await supabase
        .from("profiles")
        .select("id, full_name, email, phone")
        .eq("user_id", user.id)
        .single();
      profile = created ?? undefined;
    }

    if (profile) {
      setConsumerData({
        id: profile.id,
        full_name: profile.full_name,
        email: profile.email,
        phone: profile.phone ?? user.phone ?? null,
      });
    }

    const { data: memberships } = await supabase
      .from("prime_memberships")
      .select(`
        id,
        farmer_id,
        consumer_id,
        purchased_at,
        purchase_deadline,
        is_refunded,
        farmers (
          full_name,
          farmer_display_id,
          address
        )
      `)
      .eq("consumer_id", user.id)
      .order("purchased_at", { ascending: false });

    if (memberships) {
      const formatted: PrimeMembership[] = memberships.map((m: {
        id: string;
        farmer_id: string;
        consumer_id: string;
        purchased_at: string;
        purchase_deadline: string;
        is_refunded: boolean;
        farmers: { full_name: string; farmer_display_id: string; address?: string } | null;
      }) => ({
        id: m.id,
        farmer_id: m.farmer_id,
        consumer_id: m.consumer_id,
        purchased_at: m.purchased_at,
        purchase_deadline: m.purchase_deadline,
        is_refunded: m.is_refunded,
        farmer_name: m.farmers?.full_name || "Unknown Farmer",
        farmer_display_id: m.farmers?.farmer_display_id || "N/A",
        farmer_location: m.farmers?.address || "—",
      }));
      setPrimeMemberships(formatted);
    }

    const selectOrders = (includeAdvancePaid: boolean) => {
      const columns = [
        "id",
        "status",
        "total_amount",
        "created_at",
        "delivery_city",
        "delivery_state",
        "delivery_address",
        "delivery_pincode",
      ];
      if (includeAdvancePaid) columns.push("advance_paid");
      return supabase
        .from("orders")
        .select(columns.join(", "))
        .eq("consumer_id", user.id)
        .order("created_at", { ascending: false });
    };

    let ordersResponse = await selectOrders(true);
    if (ordersResponse.error) {
      const msg = (ordersResponse.error.message || "").toLowerCase();
      const missingAdvancePaid = msg.includes("advance_paid") && (msg.includes("schema cache") || msg.includes("column") || msg.includes("not found"));
      if (missingAdvancePaid) {
        ordersResponse = await selectOrders(false);
      }
    }

    if (ordersResponse.error) {
      console.error("orders fetch error:", ordersResponse.error);
      console.error("user.id:", user.id);
      setFetchError(ordersResponse.error.message || "Failed to load orders.");
    }
    const placedOrders = (ordersResponse.data as ConsumerOrder[]) ?? [];
    setOrders(placedOrders);

    const orderIds = placedOrders.map((o) => o.id);
    if (orderIds.length > 0) {
      const { data: shipRows, error: shipErr } = await supabase.from("order_shipments").select("*").in("order_id", orderIds);
      if (!shipErr && shipRows) {
        const sm: Record<string, OrderShipmentRow> = {};
        for (const s of shipRows as OrderShipmentRow[]) {
          sm[s.order_id] = s;
        }
        setShipmentsByOrderId(sm);
      } else {
        if (import.meta.env.DEV && shipErr) console.warn("order_shipments:", shipErr);
        setShipmentsByOrderId({});
      }
    } else {
      setShipmentsByOrderId({});
    }

    const { data: orderItemsData, error: orderItemsError } = await supabase
      .from("order_items")
      .select("id, order_id, product_id, product_name, quantity, unit_price, farmer_id, orders!inner(consumer_id)")
      .eq("orders.consumer_id", user.id);
    if (orderItemsError) {
      console.error("order_items fetch:", orderItemsError);
      setFetchError((prev) => prev ?? (orderItemsError.message || "Failed to load order items."));
      setOrderItemsByOrderId({});
    } else {
      const grouped: Record<string, ConsumerOrderItem[]> = {};
      for (const row of (orderItemsData || []) as unknown as (ConsumerOrderItem & { orders?: unknown })[]) {
        if (!grouped[row.order_id]) grouped[row.order_id] = [];
        grouped[row.order_id].push({
          id: row.id,
          order_id: row.order_id,
          product_id: row.product_id,
          product_name: row.product_name,
          quantity: Number(row.quantity),
          unit_price: Number(row.unit_price),
          farmer_id: row.farmer_id,
        });
      }
      setOrderItemsByOrderId(grouped);
    }

    const { data: refundRows, error: refundError } = await supabase
      .from("refund_requests")
      .select("id, order_item_id, status, reason, created_at")
      .eq("consumer_id", user.id)
      .order("created_at", { ascending: false });
    if (refundError) {
      // If table not deployed yet, don't break dashboard
      console.warn("refund_requests fetch:", refundError);
      setRefundsByOrderItemId({});
    } else {
      const map: Record<string, RefundRequest> = {};
      for (const r of (refundRows || []) as unknown as RefundRequest[]) {
        if (!map[r.order_item_id]) map[r.order_item_id] = r;
      }
      setRefundsByOrderItemId(map);
    }

    const { data: favData, error: favError } = await supabase
      .from("product_favorites")
      .select(
        `
        id,
        created_at,
        products ( id, name, price, unit, image_url, is_active )
      `
      )
      .eq("user_id", user.id)
      .order("created_at", { ascending: false });

    if (favError) {
      if (import.meta.env.DEV) console.warn("product_favorites fetch:", favError);
      setFavorites([]);
    } else {
      type FavRow = {
        id: string;
        created_at: string;
        products: {
          id: string;
          name: string;
          price: number;
          unit: string;
          image_url: string | null;
          is_active: boolean | null;
        } | null;
      };
      const rows = (favData ?? []) as FavRow[];
      setFavorites(
        rows
          .filter((r) => r.products?.id)
          .map((r) => ({
            favoriteId: r.id,
            productId: r.products!.id,
            name: r.products!.name,
            price: Number(r.products!.price),
            unit: r.products!.unit,
            imageUrl: r.products!.image_url,
            savedAt: r.created_at,
          }))
      );
    }

    setIsLoading(false);
  }, [user]);

  useEffect(() => {
    if (!authLoading && user) {
      fetchConsumerData();
    } else if (!authLoading && !user) {
      navigate("/login");
    }
  }, [user, authLoading, navigate, fetchConsumerData]);

  // Real-time: refetch when orders change (status updates, new orders)
  useEffect(() => {
    if (!user) return;
    const channel = supabase
      .channel("consumer-orders")
      .on("postgres_changes", { event: "*", schema: "public", table: "orders" }, () => {
        fetchConsumerData();
      })
      .on("postgres_changes", { event: "*", schema: "public", table: "order_items" }, () => {
        fetchConsumerData();
      })
      .on("postgres_changes", { event: "*", schema: "public", table: "order_shipments" }, () => {
        fetchConsumerData();
      })
      .on("postgres_changes", { event: "*", schema: "public", table: "refund_requests" }, () => {
        fetchConsumerData();
      })
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "product_favorites", filter: `user_id=eq.${user.id}` },
        () => {
          fetchConsumerData();
        }
      )
      .subscribe();
    return () => {
      supabase.removeChannel(channel);
    };
  }, [user, fetchConsumerData]);

  const removeFavorite = async (favoriteId: string) => {
    setRemovingFavoriteId(favoriteId);
    try {
      const { error } = await supabase.from("product_favorites").delete().eq("id", favoriteId);
      if (error) throw error;
      setFavorites((prev) => prev.filter((f) => f.favoriteId !== favoriteId));
      toast.success("Removed from favourites");
    } catch (e) {
      const msg = formatUnknownError(e);
      toast.error(msg.includes("product_favorites") ? "Favourites not available yet. Run the latest Supabase migration." : msg);
    } finally {
      setRemovingFavoriteId(null);
    }
  };

  const openInvoice = async (order: ConsumerOrder) => {
    const lines = orderItemsByOrderId[order.id];
    if (!lines?.length) return;
    const { data: f } = await supabase
      .from("farmers")
      .select("full_name, gst_number, address")
      .eq("id", lines[0].farmer_id)
      .maybeSingle();
    setInvoiceCtx({
      order,
      lines,
      seller: f ?? { full_name: "Farmer", gst_number: null, address: null },
    });
    setInvoiceOpen(true);
  };

  const openRefundDialog = (item: ConsumerOrderItem) => {
    setRefundForItem(item);
    setRefundReason("");
    setRefundDialogOpen(true);
  };

  const submitRefundRequest = async () => {
    if (!user?.id || !refundForItem) return;
    const reason = refundReason.trim();
    if (!reason) return;
    setRefundSubmitting(true);
    try {
      const { error } = await supabase.from("refund_requests").insert({
        order_id: refundForItem.order_id,
        order_item_id: refundForItem.id,
        consumer_id: user.id,
        farmer_id: refundForItem.farmer_id,
        reason,
        status: "pending",
      });
      if (error) throw error;
      setRefundDialogOpen(false);
      setRefundForItem(null);
      setRefundReason("");
      toast.success("Refund request submitted.");
      await fetchConsumerData();
    } catch (e) {
      console.error("refund insert:", e);
      const msg = e instanceof Error ? e.message : String(e);
      const hint = msg.includes("refund_requests")
        ? "Refund feature not deployed in DB. Run the latest Supabase migration."
        : msg;
      toast.error(hint);
    } finally {
      setRefundSubmitting(false);
    }
  };

  const handleSearch = (e: React.FormEvent) => {
    e.preventDefault();
    const q = searchQuery.trim();
    const params = new URLSearchParams();
    if (q) params.set("q", q);
    if (locationValue && locationValue !== "__all__") params.set("city", locationValue);
    navigate(params.toString() ? `/products?${params.toString()}` : "/products");
  };

  // Not logged in: don't render dashboard (redirect happens in useEffect)
  if (!authLoading && !user) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-background">
        <Loader2 className="w-8 h-8 animate-spin text-primary" />
      </div>
    );
  }

  if (authLoading || (user && isLoading)) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-background">
        <Loader2 className="w-8 h-8 animate-spin text-primary" />
      </div>
    );
  }

  return (
    <DashboardLayout
      userName={consumerData?.full_name || user?.email?.split("@")[0] || "User"}
      userLocation="Mangalore"
      userPhone={consumerData?.phone || user?.phone || null}
      isVerified={!!(consumerData?.phone || user?.phone)}
      verifiedLink={{ label: "Become Verified Buyer", path: "/consumer-dashboard/profile" }}
      sidebarLinks={[
        { path: "/consumer-dashboard", label: "Dashboard" },
        { path: "/consumer-dashboard/messages", label: "Messages" },
        { path: "/consumer-dashboard/profile", label: "My Profile" },
        { path: "/#help", label: "Help and support" },
      ]}
    >
      {section === "profile" && (
      <Card className="border-border mb-6">
        <CardHeader>
          <CardTitle className="font-serif text-lg">My Profile</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <div>
            <p className="text-sm text-muted-foreground">Name</p>
            <p className="font-medium">{consumerData?.full_name || "—"}</p>
          </div>
          <div>
            <p className="text-sm text-muted-foreground">Email</p>
            <p className="font-medium">{consumerData?.email || user?.email || "—"}</p>
          </div>
          <div>
            <p className="text-sm text-muted-foreground">Phone</p>
            <p className="font-medium">{consumerData?.phone || user?.phone || "—"}</p>
          </div>
          <p className="text-xs text-muted-foreground">Add your phone to become a verified buyer. Contact support to update details.</p>
        </CardContent>
      </Card>
      )}

      {section === "messages" && (
      <Card className="border-border mb-6">
        <CardHeader>
          <CardTitle className="font-serif text-lg">Messages</CardTitle>
        </CardHeader>
        <CardContent>
          {user ? (
            <NotificationsPanel userId={user.id} audience="buyer" />
          ) : (
            <div className="text-center py-10 text-muted-foreground">
              <p className="font-medium text-foreground">Sign in to view messages</p>
            </div>
          )}
        </CardContent>
      </Card>
      )}

      {section === "dashboard" && (
      <>
      {/* Delivery address – same as farmers: get location, see city/zip (works for any address) */}
      <div className="mb-6">
        <DeliverToLocation />
      </div>

      {/* Search bar - IndiaMART style */}
      <div className="mb-6">
        <form onSubmit={handleSearch} className="flex flex-col sm:flex-row gap-3 max-w-2xl">
          <Select value={locationValue} onValueChange={setLocationValue}>
            <SelectTrigger className="w-full sm:w-[160px] h-10 border-border bg-muted/50">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {LOCATION_OPTIONS.map((opt) => (
                <SelectItem key={opt.value} value={opt.value}>{opt.label}</SelectItem>
              ))}
            </SelectContent>
          </Select>
          <div className="flex flex-1 min-w-0">
            <Input
              type="text"
              placeholder="Enter product / service"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="h-10 rounded-r-none border-r-0"
            />
            <Button type="submit" variant="default" size="default" className="h-10 rounded-l-none px-4 bg-primary hover:bg-primary/90">
              <Search className="w-4 h-4" />
            </Button>
          </div>
        </form>
      </div>

      {/* Two columns: My Orders (center) | My Favourites (right) */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* My Orders - real orders from farmers (real-time) */}
        <div className="lg:col-span-2">
          <Card className="border-border shadow-sm">
            <CardHeader className="pb-3">
              <CardTitle className="font-serif text-lg flex items-center gap-2">
                <Package className="w-5 h-5 text-primary" />
                My Orders
              </CardTitle>
            </CardHeader>
            <CardContent>
              {orders.length === 0 ? (
                <div className="text-center py-10 text-muted-foreground">
                  <Package className="w-12 h-12 mx-auto mb-4 opacity-50" />
                  <p className="font-medium text-foreground">No orders yet</p>
                  <p className="text-sm mt-1">Orders you place from farmers will appear here with live status updates.</p>
                  {fetchError ? (
                    <div className="mt-4 rounded-lg border border-destructive/40 bg-destructive/5 p-3 text-left text-sm text-destructive">
                      <p className="font-semibold">Unable to load your orders</p>
                      <p>{fetchError}</p>
                      <p className="mt-2 text-xs text-muted-foreground">Confirm you are signed in with the same consumer account you used for checkout.</p>
                    </div>
                  ) : (
                    <Button variant="outline" size="sm" className="mt-4" onClick={() => navigate("/products")}> 
                      Browse Products
                    </Button>
                  )}
                  {user && (
                    <p className="text-xs text-muted-foreground mt-4">
                      Current user ID: <span className="font-mono text-foreground">{user.id}</span>
                    </p>
                  )}
                </div>
              ) : (
                <div className="space-y-4">
                  {orders.map((order) => (
                    <div
                      key={order.id}
                      className="rounded-lg border border-border p-4 hover:bg-muted/30 transition-colors"
                    >
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <div>
                          <p className="font-medium text-foreground">Order #{order.id.slice(0, 8)}</p>
                          <p className="text-xs text-muted-foreground flex items-center gap-1 mt-1">
                            <MapPin className="w-3 h-3" /> {order.delivery_city}, {order.delivery_state}
                          </p>
                        </div>
                        <span className="text-xs text-muted-foreground">
                          {new Date(order.created_at).toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "2-digit" })}
                        </span>
                      </div>
                      <div className="text-sm text-muted-foreground mt-2 space-y-1">
                        <p>
                          ₹{Number(order.total_amount).toFixed(2)} ·{" "}
                          <span
                            className={
                              order.status.toLowerCase() === "confirmed"
                                ? "font-semibold text-green-700 dark:text-green-400"
                                : "font-medium text-foreground capitalize"
                            }
                          >
                            {formatOrderStatusLabel(order.status)}
                          </span>
                        </p>
                        {order.status.toLowerCase() === "pending" && order.advance_paid && (
                          <p className="text-xs">Advance received by the platform. The farmer will confirm your order soon.</p>
                        )}
                      </div>

                      <div className="mt-3 flex flex-wrap gap-2">
                        <Button type="button" variant="outline" size="sm" className="gap-2" onClick={() => void openInvoice(order)}>
                          <FileText className="w-4 h-4" />
                          GST invoice (sample)
                        </Button>
                      </div>

                      <div className="mt-4 pt-3 border-t border-border">
                        <OrderTimeline
                          orderStatus={order.status}
                          advancePaid={!!order.advance_paid}
                          createdAt={order.created_at}
                          shipment={shipmentsByOrderId[order.id] ?? null}
                        />
                      </div>

                      {(orderItemsByOrderId[order.id]?.length ?? 0) > 0 && (
                        <div className="mt-3 pt-3 border-t border-border space-y-2">
                          {orderItemsByOrderId[order.id]!.map((item) => {
                            const refund = refundsByOrderItemId[item.id];
                            const refundStatus = refund?.status;
                            const canRequestRefund = !refundStatus;
                            return (
                              <div key={item.id} className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                                <div className="min-w-0">
                                  <p className="text-sm font-medium text-foreground truncate">{item.product_name}</p>
                                  <p className="text-xs text-muted-foreground">
                                    Qty: {item.quantity} · ₹{Number(item.unit_price).toFixed(2)} each
                                  </p>
                                </div>
                                <div className="flex items-center gap-2 shrink-0">
                                  {refundStatus && (
                                    <span
                                      className={[
                                        "text-xs px-2 py-1 rounded-full border",
                                        refundStatus === "rejected"
                                          ? "border-destructive/30 text-destructive bg-destructive/5"
                                          : refundStatus === "approved" || refundStatus === "processed"
                                            ? "border-green-700/30 text-green-700 dark:text-green-400 bg-green-500/5"
                                            : "border-border text-muted-foreground bg-muted/40",
                                      ].join(" ")}
                                      title={refund?.reason || ""}
                                    >
                                      {formatRefundStatusLabel(refundStatus)}
                                    </span>
                                  )}
                                  <Button
                                    variant="outline"
                                    size="sm"
                                    className="gap-2"
                                    disabled={!canRequestRefund}
                                    onClick={() => openRefundDialog(item)}
                                  >
                                    <RotateCcw className="w-4 h-4" />
                                    {canRequestRefund ? "Request refund" : "Refund requested"}
                                  </Button>
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>
          {primeMemberships.length > 0 && (
            <Card className="border-border shadow-sm mt-6">
              <CardHeader className="pb-3">
                <CardTitle className="font-serif text-lg flex items-center gap-2">
                  <Crown className="w-5 h-5 text-primary" />
                  Connected Farmers (Prime)
                </CardTitle>
              </CardHeader>
              <CardContent>
                <div className="space-y-3">
                  {primeMemberships.map((membership) => (
                    <div key={membership.id} className="flex items-center justify-between rounded-lg border border-border p-3">
                      <div>
                        <p className="font-medium text-foreground">{membership.farmer_name}</p>
                        <p className="text-xs text-muted-foreground">{membership.farmer_display_id}</p>
                      </div>
                      <Button variant="outline" size="sm" onClick={() => navigate(`/products?farmer=${membership.farmer_id}`)}>
                        View products
                      </Button>
                    </div>
                  ))}
                </div>
              </CardContent>
            </Card>
          )}
        </div>

        {/* My Favourites - right panel */}
        <div className="lg:col-span-1">
          <Card className="border-border shadow-sm">
            <CardHeader className="pb-3">
              <CardTitle className="font-serif text-lg flex items-center gap-2">
                <Heart className="w-5 h-5 text-primary" />
                My Favourites
              </CardTitle>
            </CardHeader>
            <CardContent>
              {favorites.length === 0 ? (
                <div className="text-center py-10 text-muted-foreground">
                  <Heart className="w-12 h-12 mx-auto mb-4 opacity-50" />
                  <p className="font-medium text-foreground">No favourites yet</p>
                  <p className="text-sm mt-1">Save products you like to find them here.</p>
                  <Button
                    variant="default"
                    size="sm"
                    className="mt-4 bg-primary hover:bg-primary/90"
                    onClick={() => navigate("/products")}
                  >
                    Start Exploring
                  </Button>
                </div>
              ) : (
                <ul className="space-y-3">
                  {favorites.map((f) => (
                    <li
                      key={f.favoriteId}
                      className="flex gap-3 rounded-lg border border-border p-3 bg-card hover:bg-muted/30 transition-colors"
                    >
                      <Link to={`/product/${f.productId}`} className="shrink-0 w-16 h-16 rounded-md overflow-hidden bg-muted">
                        <img
                          src={f.imageUrl || noProductImage}
                          alt=""
                          className="w-full h-full object-cover"
                        />
                      </Link>
                      <div className="min-w-0 flex-1">
                        <Link to={`/product/${f.productId}`} className="font-medium text-sm text-foreground hover:text-primary line-clamp-2">
                          {f.name}
                        </Link>
                        <p className="text-xs text-muted-foreground mt-0.5">
                          ₹{f.price.toFixed(2)}/{f.unit}
                        </p>
                      </div>
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        className="shrink-0 text-muted-foreground hover:text-destructive"
                        disabled={removingFavoriteId === f.favoriteId}
                        onClick={() => removeFavorite(f.favoriteId)}
                        aria-label="Remove from favourites"
                      >
                        {removingFavoriteId === f.favoriteId ? (
                          <Loader2 className="w-4 h-4 animate-spin" />
                        ) : (
                          <Trash2 className="w-4 h-4" />
                        )}
                      </Button>
                    </li>
                  ))}
                </ul>
              )}
            </CardContent>
          </Card>
        </div>
      </div>
      </>
      )}

      <Dialog open={invoiceOpen} onOpenChange={setInvoiceOpen}>
        <DialogContent className="max-w-3xl max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Tax invoice (sample)</DialogTitle>
          </DialogHeader>
          {invoiceCtx ? (
            <OrderInvoiceView
              order={{
                id: invoiceCtx.order.id,
                created_at: invoiceCtx.order.created_at,
                total_amount: invoiceCtx.order.total_amount,
                delivery_address: invoiceCtx.order.delivery_address || "—",
                delivery_city: invoiceCtx.order.delivery_city,
                delivery_state: invoiceCtx.order.delivery_state,
                delivery_pincode: invoiceCtx.order.delivery_pincode || "—",
              }}
              lines={invoiceCtx.lines.map((l) => ({
                product_name: l.product_name,
                quantity: l.quantity,
                unit_price: l.unit_price,
              }))}
              buyerDisplay={consumerData?.full_name || "Buyer"}
              buyerEmail={consumerData?.email ?? null}
              sellerName={invoiceCtx.seller.full_name}
              sellerGstin={invoiceCtx.seller.gst_number}
              sellerAddress={invoiceCtx.seller.address}
            />
          ) : null}
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => window.print()}>
              Print
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={refundDialogOpen} onOpenChange={setRefundDialogOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Request refund</DialogTitle>
          </DialogHeader>
          <div className="space-y-4">
            <div>
              <p className="text-sm text-muted-foreground">Product</p>
              <p className="font-medium text-foreground">{refundForItem?.product_name || "—"}</p>
            </div>
            <div className="space-y-2">
              <Label htmlFor="refund-reason">Reason</Label>
              <div className="flex flex-wrap gap-2">
                {REFUND_REASON_OPTIONS.map((option) => (
                  <Button
                    key={option}
                    variant={refundReason === option ? "secondary" : "outline"}
                    size="sm"
                    className="rounded-full px-3"
                    onClick={() => setRefundReason(option === "Other" ? "" : option)}
                  >
                    {option}
                  </Button>
                ))}
              </div>
              <Textarea
                id="refund-reason"
                value={refundReason}
                onChange={(e) => setRefundReason(e.target.value)}
                placeholder="Explain the issue (e.g. wrong item, damaged, not delivered, quality issue...)"
                rows={4}
              />
              <p className="text-xs text-muted-foreground">
                Refund requests are reviewed by support. You will see the status here once updated.
              </p>
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setRefundDialogOpen(false)} disabled={refundSubmitting}>
              Cancel
            </Button>
            <Button
              onClick={submitRefundRequest}
              disabled={refundSubmitting || !refundReason.trim() || !refundForItem}
              className="gap-2"
            >
              {refundSubmitting ? <Loader2 className="w-4 h-4 animate-spin" /> : <RotateCcw className="w-4 h-4" />}
              Submit request
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </DashboardLayout>
  );
};

export default ConsumerDashboard;
