import { useState, useEffect, useRef } from "react";
import { Link, useNavigate } from "react-router-dom";
import { QRCodeSVG } from "qrcode.react";
import Navbar from "@/components/Navbar";
import Footer from "@/components/Footer";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Checkbox } from "@/components/ui/checkbox";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { useCart } from "@/contexts/CartContext";
import { useAuth } from "@/hooks/useAuth";
import { useIsFarmer } from "@/hooks/useIsFarmer";
import { supabase } from "@/integrations/supabase/client";
import { invokeEdgeFunction } from "@/lib/invokeEdgeFunction";
import { INDIAN_CITIES, INDIAN_STATES } from "@/data/indianLocations";
import { CreditCard, Loader2, MapPin, Banknote, Store, Info, QrCode } from "lucide-react";
import { toast } from "sonner";

type PaymentMethod = "upi_qr" | "card";

type SavedAddressRow = {
  id: string;
  label: string;
  line1: string;
  city: string;
  state: string;
  pincode: string;
  phone: string | null;
};

const Checkout = () => {
  const navigate = useNavigate();
  const { user, loading: authLoading } = useAuth();
  const { loading: farmerLoading } = useIsFarmer();
  const { items, refreshCart } = useCart();

  const [deliveryAddress, setDeliveryAddress] = useState("");
  const [deliveryCity, setDeliveryCity] = useState("");
  const [deliveryState, setDeliveryState] = useState("Karnataka");
  const [deliveryPincode, setDeliveryPincode] = useState("");
  const [guestName, setGuestName] = useState("");
  const [guestEmail, setGuestEmail] = useState("");
  const [guestPhone, setGuestPhone] = useState("");
  const [savedAddresses, setSavedAddresses] = useState<SavedAddressRow[]>([]);
  const [saveAddressChecked, setSaveAddressChecked] = useState(false);
  const [addressLabel, setAddressLabel] = useState("Home");
  const [acceptTerms, setAcceptTerms] = useState(false);
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>("upi_qr");
  const [placing, setPlacing] = useState(false);
  const [orderPlaced, setOrderPlaced] = useState<{ orderId: string; total: number; advanceAmount: number } | null>(null);
  const [qrPayment, setQrPayment] = useState<{ qrId: string; imageUrl: string; closeBy: number } | null>(null);
  const [qrImageFailed, setQrImageFailed] = useState(false);
  const pollRef = useRef<ReturnType<typeof setInterval> | null>(null);

  useEffect(
    () => () => {
      if (pollRef.current) clearInterval(pollRef.current);
    },
    []
  );

  useEffect(() => {
    if (!user) return;
    let cancelled = false;
    (async () => {
      const { data, error } = await supabase
        .from("saved_addresses")
        .select("id, label, line1, city, state, pincode, phone")
        .eq("user_id", user.id)
        .order("is_default", { ascending: false })
        .order("created_at", { ascending: false });
      if (!cancelled && !error && data) setSavedAddresses(data as SavedAddressRow[]);
    })();
    return () => {
      cancelled = true;
    };
  }, [user?.id]);

  const applySavedAddress = (id: string) => {
    const a = savedAddresses.find((x) => x.id === id);
    if (!a) return;
    setDeliveryAddress(a.line1);
    setDeliveryCity(a.city);
    setDeliveryState(a.state);
    setDeliveryPincode(a.pincode);
    if (a.phone) setGuestPhone(a.phone);
  };

  const total = items.reduce((sum, i) => sum + (i.product ? Number(i.product.price) * i.quantity : 0), 0);
  const advancePercent = 0.05;
  const advanceAmount = Math.max(50, Math.ceil(total * advancePercent));
  const balanceAtPickup = total - advanceAmount;

  const maybeSaveAddress = async () => {
    if (!user || !saveAddressChecked) return;
    const pincode = deliveryPincode.trim().replace(/\D/g, "").slice(0, 6);
    await supabase.from("saved_addresses").insert({
      user_id: user.id,
      label: addressLabel.trim() || "Saved",
      line1: deliveryAddress.trim(),
      city: deliveryCity.trim(),
      state: deliveryState.trim(),
      pincode,
      phone: guestPhone.trim() || null,
      is_default: false,
    });
  };

  const createOrderInDb = async (opts?: { advancePaid?: boolean }): Promise<string> => {
    if (!user) throw new Error("Not logged in");
    const address = deliveryAddress.trim();
    const city = deliveryCity.trim();
    const state = deliveryState.trim();
    const pincode = deliveryPincode.trim().replace(/\D/g, "").slice(0, 6);
    const basePayload = {
      consumer_id: user.id,
      status: "pending",
      delivery_address: address,
      delivery_city: city,
      delivery_state: state,
      delivery_pincode: pincode,
      total_amount: Number(total.toFixed(2)),
    };

    let orderInsert = await supabase
      .from("orders")
      .insert({ ...basePayload, advance_paid: opts?.advancePaid ?? false })
      .select("id")
      .single();

    if (orderInsert.error) {
      const msg = (orderInsert.error.message || "").toLowerCase();
      const missingAdvancePaid =
        msg.includes("advance_paid") && (msg.includes("schema cache") || msg.includes("column") || msg.includes("not found"));
      if (missingAdvancePaid) {
        orderInsert = await supabase.from("orders").insert(basePayload).select("id").single();
      }
    }

    const { data: order, error: orderErr } = orderInsert;
    if (orderErr) throw new Error(orderErr.message || "Failed to create order");
    if (!order?.id) throw new Error("Failed to create order");
    for (const item of items) {
      if (!item.product?.farmer_id) continue;
      const { error: itemErr } = await supabase.from("order_items").insert({
        order_id: order.id,
        product_id: item.product_id,
        farmer_id: item.product.farmer_id,
        quantity: item.quantity,
        unit_price: Number(Number(item.product.price).toFixed(2)),
        product_name: item.product.name,
      });
      if (itemErr) throw new Error(itemErr.message || "Failed to add order items");
    }
    await supabase.from("cart_items").delete().eq("user_id", user.id);
    await refreshCart();
    void invokeEdgeFunction("send-order-emails", { orderId: order.id, event: "placed" }, { bearer: "anon" });
    return order.id;
  };

  const createGuestOrderViaEdge = async (advancePaid: boolean) => {
    const pincode = deliveryPincode.trim().replace(/\D/g, "").slice(0, 6);
    const { data, error } = await invokeEdgeFunction<{
      ok?: boolean;
      orderId?: string;
      accessToken?: string;
      error?: string;
    }>(
      "guest-checkout",
      {
        guestEmail: guestEmail.trim(),
        guestName: guestName.trim(),
        guestPhone: guestPhone.trim(),
        deliveryAddress: deliveryAddress.trim(),
        deliveryCity: deliveryCity.trim(),
        deliveryState: deliveryState.trim(),
        deliveryPincode: pincode,
        advancePaid,
        items: items.map((i) => ({ product_id: i.product_id, quantity: i.quantity })),
      },
      { bearer: "anon" }
    );
    const errMsg = error || (data && "error" in data ? String((data as { error?: string }).error) : null);
    if (errMsg || !data?.orderId) {
      throw new Error(errMsg || "Guest checkout failed. Deploy Edge Function `guest-checkout` and run the latest DB migration.");
    }
    try {
      localStorage.removeItem("farmfresh_cart");
    } catch {
      /* ignore */
    }
    await refreshCart();
    void invokeEdgeFunction("send-order-emails", { orderId: data.orderId, event: "placed" }, { bearer: "anon" });
    const token = data.accessToken ? encodeURIComponent(data.accessToken) : "";
    navigate(`/order-confirmation/${data.orderId}${token ? `?token=${token}` : ""}`);
  };

  const validateAddressFields = () => {
    const address = deliveryAddress.trim();
    const city = deliveryCity.trim();
    const state = deliveryState.trim();
    const pincode = deliveryPincode.trim().replace(/\D/g, "").slice(0, 6);
    if (!address || !city || !state || !pincode) {
      toast.error("Please fill delivery address, city, state and pincode.");
      return false;
    }
    if (pincode.length !== 6) {
      toast.error("Please enter a valid 6-digit pincode.");
      return false;
    }
    if (items.length === 0) {
      toast.error("Your cart is empty.");
      return false;
    }
    for (const item of items) {
      if (!item.product?.farmer_id) {
        toast.error("Some cart items are missing product details. Refresh the cart.");
        return false;
      }
    }
    return true;
  };

  const validateCheckout = () => {
    if (!validateAddressFields()) return false;
    if (!user) {
      if (!guestName.trim()) {
        toast.error("Please enter your name.");
        return false;
      }
      if (!guestEmail.trim() || !guestEmail.includes("@")) {
        toast.error("Please enter a valid email.");
        return false;
      }
    }
    if (!acceptTerms) {
      toast.error("Please accept the Terms & Privacy to continue.");
      return false;
    }
    return true;
  };

  const finalizePaidOrder = async (advancePaid: boolean) => {
    if (user) {
      const orderId = await createOrderInDb({ advancePaid });
      await maybeSaveAddress();
      setOrderPlaced({ orderId, total, advanceAmount });
      toast.success(
        advancePaid
          ? "Advance paid! Order confirmed. Visit farmer to pay balance and collect."
          : "Order placed. Set up Razorpay for online advance."
      );
      return;
    }
    await createGuestOrderViaEdge(advancePaid);
  };

  const openCardModal = async () => {
    if (!validateCheckout()) return;
    setPlacing(true);
    try {
      const amountPaise = Math.round(advanceAmount * 100);
      const { data: rzpData, error: rzpErr } = await invokeEdgeFunction<{
        orderId?: string;
        keyId?: string;
        error?: string;
      }>("create-razorpay-order", { amount: amountPaise });
      if (rzpErr || !rzpData?.orderId) {
        const errMsg = rzpErr || "Payment gateway not configured";
        console.error("Razorpay create-razorpay-order:", rzpErr, rzpData);
        const hint =
          /razorpay not configured|not configured|key|secret/i.test(errMsg)
            ? " → Supabase: Edge Functions → Secrets: RAZORPAY_KEY_ID & RAZORPAY_KEY_SECRET."
            : "";
        toast.info(`Payment unavailable: ${errMsg}${hint || " — placing order without advance."}`);
        await finalizePaidOrder(false);
        setPlacing(false);
        return;
      }
      const loadRazorpay = () =>
        new Promise((resolve) => {
          if ((window as { Razorpay?: unknown }).Razorpay) return resolve(true);
          const s = document.createElement("script");
          s.src = "https://checkout.razorpay.com/v1/checkout.js";
          s.onload = () => resolve(true);
          document.body.appendChild(s);
        });
      await loadRazorpay();
      const Razorpay = (window as { Razorpay?: new (o: Record<string, unknown>) => { open: () => void } }).Razorpay;
      if (!Razorpay) throw new Error("Razorpay failed to load");
      new Razorpay({
        key: rzpData.keyId,
        order_id: rzpData.orderId,
        name: "FarmFresh",
        description: `Advance payment of ₹${advanceAmount} to reserve your order`,
        handler: async (res: { razorpay_payment_id: string }) => {
          try {
            await finalizePaidOrder(true);
          } catch (e) {
            toast.error(e instanceof Error ? e.message : "Order failed. Payment ID: " + res.razorpay_payment_id);
          } finally {
            setPlacing(false);
          }
        },
        modal: { ondismiss: () => setPlacing(false) },
      }).open();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Failed to place order.");
      setPlacing(false);
    }
  };

  const handlePlaceOrder = async () => {
    if (!validateCheckout()) return;

    if (paymentMethod === "card") {
      await openCardModal();
      return;
    }

    setPlacing(true);
    try {
      const amountPaise = Math.round(advanceAmount * 100);
      const { data: qrData, error: qrErr } = await invokeEdgeFunction<{
        qrId?: string;
        imageUrl?: string;
        closeBy?: number;
        error?: string;
      }>("create-razorpay-qr", { amount: amountPaise });

      if (qrErr || !qrData?.qrId) {
        const qMsg = qrErr;
        if (qMsg) console.error("create-razorpay-qr:", qMsg);
        setPlacing(false);
        toast.error(
          qMsg ? `QR could not be created: ${qMsg} Trying card payment next.` : "QR payment not available. Trying card payment..."
        );
        await openCardModal();
        return;
      }

      setQrImageFailed(false);
      setQrPayment({
        qrId: qrData.qrId,
        imageUrl: qrData.imageUrl || "",
        closeBy: qrData.closeBy ?? 0,
      });
      setPlacing(false);
      if (!qrData.imageUrl) {
        toast.info("Payment link will appear as a scannable QR. If it is empty, use Card payment.");
      }

      pollRef.current = setInterval(async () => {
        const { data: status } = await invokeEdgeFunction<{ paid?: boolean }>("check-razorpay-qr-status", {
          qrId: qrData.qrId,
        });
        if (status?.paid) {
          if (pollRef.current) clearInterval(pollRef.current);
          pollRef.current = null;
          setQrPayment(null);
          try {
            await finalizePaidOrder(true);
          } catch (e) {
            toast.error(e instanceof Error ? e.message : "Order failed.");
          }
        }
      }, 2500);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Failed to place order.");
      setPlacing(false);
    }
  };

  const closeQrDialog = () => {
    if (pollRef.current) clearInterval(pollRef.current);
    pollRef.current = null;
    setQrPayment(null);
    setQrImageFailed(false);
  };

  const paymentLabels: Record<PaymentMethod, string> = {
    upi_qr: "Scan QR (GPay, PhonePe, Paytm)",
    card: "Card / Net Banking",
  };

  if (authLoading || farmerLoading) {
    return (
      <div className="min-h-screen bg-background">
        <Navbar />
        <div className="pt-24 flex items-center justify-center min-h-[40vh]">
          <Loader2 className="w-8 h-8 animate-spin text-primary" />
        </div>
        <Footer />
      </div>
    );
  }

  if (orderPlaced && user) {
    return (
      <div className="min-h-screen bg-background">
        <Navbar />
        <div className="pt-24 pb-20 container mx-auto px-4 max-w-lg">
          <Card className="border-border">
            <CardContent className="pt-8 pb-8 text-center space-y-4">
              <div className="w-14 h-14 rounded-full bg-primary/10 flex items-center justify-center mx-auto">
                <Banknote className="w-7 h-7 text-primary" />
              </div>
              <h2 className="font-serif text-2xl font-bold text-foreground">Order placed successfully</h2>
              <p className="text-muted-foreground">
                Order ID: <span className="font-mono text-foreground">{orderPlaced.orderId.slice(0, 8)}...</span>
              </p>
              <div className="border-t border-border pt-4 space-y-2">
                <p className="text-sm text-muted-foreground">Advance paid via {paymentLabels[paymentMethod]}</p>
                <p className="text-xs text-muted-foreground">
                  Pay ₹{orderPlaced.advanceAmount.toFixed(2)} advance to reserve. Visit the farmer, pay ₹
                  {(orderPlaced.total - orderPlaced.advanceAmount).toFixed(2)} balance, and collect your product.
                </p>
              </div>
              <div className="flex flex-col sm:flex-row gap-3 justify-center pt-4">
                <Button asChild>
                  <Link to="/consumer-dashboard">View orders</Link>
                </Button>
                <Button asChild variant="outline">
                  <Link to="/products">Continue shopping</Link>
                </Button>
              </div>
            </CardContent>
          </Card>
        </div>
        <Footer />
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-background">
      <Navbar />
      <div className="pt-24 pb-20 container mx-auto px-4">
        <h1 className="font-serif text-3xl font-bold text-foreground mb-2">Checkout</h1>
        {!user && (
          <p className="text-sm text-muted-foreground mb-6">
            Guest checkout — you’ll get a secure link to track delivery. Already have an account?{" "}
            <Link to="/login" state={{ from: "/checkout" }} className="text-primary font-medium underline">
              Sign in
            </Link>{" "}
            for saved addresses.
          </p>
        )}

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
          <div className="space-y-6">
            {!user && (
              <Card className="border-border">
                <CardHeader>
                  <CardTitle className="text-lg">Contact</CardTitle>
                  <p className="text-sm text-muted-foreground">For order updates and GST invoice email.</p>
                </CardHeader>
                <CardContent className="space-y-3">
                  <div>
                    <Label htmlFor="g-name">Full name</Label>
                    <Input id="g-name" value={guestName} onChange={(e) => setGuestName(e.target.value)} className="mt-1" />
                  </div>
                  <div>
                    <Label htmlFor="g-email">Email</Label>
                    <Input id="g-email" type="email" value={guestEmail} onChange={(e) => setGuestEmail(e.target.value)} className="mt-1" />
                  </div>
                  <div>
                    <Label htmlFor="g-phone">Phone (optional)</Label>
                    <Input id="g-phone" value={guestPhone} onChange={(e) => setGuestPhone(e.target.value)} className="mt-1" />
                  </div>
                </CardContent>
              </Card>
            )}

            <Card className="border-border">
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <MapPin className="w-5 h-5 text-primary" />
                  Address (for order record)
                </CardTitle>
                <p className="text-sm text-muted-foreground">Pickup is from the farmer; this address is for records and courier SLA.</p>
              </CardHeader>
              <CardContent className="space-y-4">
                {user && savedAddresses.length > 0 && (
                  <div>
                    <Label>Saved addresses</Label>
                    <Select onValueChange={applySavedAddress}>
                      <SelectTrigger className="mt-1">
                        <SelectValue placeholder="Load a saved address…" />
                      </SelectTrigger>
                      <SelectContent>
                        {savedAddresses.map((a) => (
                          <SelectItem key={a.id} value={a.id}>
                            {a.label} — {a.city}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                )}
                <div>
                  <Label htmlFor="address">Address (street, area, landmark)</Label>
                  <Input
                    id="address"
                    value={deliveryAddress}
                    onChange={(e) => setDeliveryAddress(e.target.value)}
                    placeholder="e.g. 123 Main Road, Near Market"
                    className="mt-1"
                  />
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <Label>City</Label>
                    <Select value={deliveryCity} onValueChange={setDeliveryCity}>
                      <SelectTrigger className="mt-1">
                        <SelectValue placeholder="Select city" />
                      </SelectTrigger>
                      <SelectContent>
                        {INDIAN_CITIES.map((c) => (
                          <SelectItem key={c.value} value={c.label}>
                            {c.label}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                  <div>
                    <Label>State</Label>
                    <Select value={deliveryState} onValueChange={setDeliveryState}>
                      <SelectTrigger className="mt-1">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {INDIAN_STATES.map((s) => (
                          <SelectItem key={s.value} value={s.label}>
                            {s.label}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                </div>
                <div>
                  <Label htmlFor="pincode">Pincode</Label>
                  <Input
                    id="pincode"
                    value={deliveryPincode}
                    onChange={(e) => setDeliveryPincode(e.target.value.replace(/\D/g, "").slice(0, 6))}
                    placeholder="e.g. 560001"
                    maxLength={6}
                    className="mt-1"
                  />
                </div>
                {user && (
                  <div className="space-y-2 rounded-lg border border-border p-3">
                    <div className="flex items-center gap-2">
                      <Checkbox id="save-addr" checked={saveAddressChecked} onCheckedChange={(v) => setSaveAddressChecked(v === true)} />
                      <Label htmlFor="save-addr" className="font-normal cursor-pointer">
                        Save this address for next time
                      </Label>
                    </div>
                    {saveAddressChecked && (
                      <div>
                        <Label htmlFor="addr-label">Label</Label>
                        <Input
                          id="addr-label"
                          value={addressLabel}
                          onChange={(e) => setAddressLabel(e.target.value)}
                          placeholder="Home / Office"
                          className="mt-1"
                        />
                      </div>
                    )}
                  </div>
                )}
              </CardContent>
            </Card>

            <Card className="border-border">
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <CreditCard className="w-5 h-5 text-primary" />
                  Payment
                </CardTitle>
                <div className="flex gap-2 p-3 rounded-lg bg-primary/5 border border-primary/20">
                  <Info className="w-4 h-4 text-primary shrink-0 mt-0.5" />
                  <div className="text-sm text-foreground">
                    <p className="font-medium">Pickup & pay at farmer</p>
                    <p className="text-muted-foreground mt-0.5">
                      Pay a small advance online to confirm and reserve your stock. Then visit the farmer, pay the balance, and collect.
                    </p>
                  </div>
                </div>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="rounded-lg border border-border p-4 space-y-2">
                  <p className="text-sm font-medium text-foreground">Advance to reserve (pay now)</p>
                  <p className="text-2xl font-bold text-primary">₹{advanceAmount}</p>
                  <p className="text-xs text-muted-foreground">5% of total (min ₹50) — reserves stock with farmer</p>
                </div>
                <div className="space-y-2">
                  <p className="text-sm font-medium text-foreground">Pay advance via</p>
                  <div className="flex gap-3">
                    <div
                      className={`flex items-center gap-3 p-3 rounded-lg border cursor-pointer transition-colors flex-1 ${paymentMethod === "upi_qr" ? "border-primary bg-primary/5" : "border-border hover:bg-muted/50"}`}
                      onClick={() => setPaymentMethod("upi_qr")}
                    >
                      <QrCode className="w-5 h-5 text-muted-foreground" />
                      <div className="flex-1">
                        <p className="font-medium text-foreground">Scan QR</p>
                        <p className="text-xs text-muted-foreground">GPay, PhonePe, Paytm — Real-time</p>
                      </div>
                      {paymentMethod === "upi_qr" && <span className="text-primary text-sm font-medium">Selected</span>}
                    </div>
                    <div
                      className={`flex items-center gap-3 p-3 rounded-lg border cursor-pointer transition-colors flex-1 ${paymentMethod === "card" ? "border-primary bg-primary/5" : "border-border hover:bg-muted/50"}`}
                      onClick={() => setPaymentMethod("card")}
                    >
                      <CreditCard className="w-5 h-5 text-muted-foreground" />
                      <div className="flex-1">
                        <p className="font-medium text-foreground">Card</p>
                        <p className="text-xs text-muted-foreground">Debit / Credit / Net Banking</p>
                      </div>
                      {paymentMethod === "card" && <span className="text-primary text-sm font-medium">Selected</span>}
                    </div>
                  </div>
                </div>
                <div className="flex gap-2 p-3 rounded-lg bg-muted/50 border border-border">
                  <Store className="w-4 h-4 text-muted-foreground shrink-0 mt-0.5" />
                  <div className="text-xs text-muted-foreground">
                    <p className="font-medium text-foreground">At pickup</p>
                    <p>Pay ₹{balanceAtPickup.toFixed(2)} to the farmer when you collect your product.</p>
                  </div>
                </div>
              </CardContent>
            </Card>

            <div className="flex items-start gap-2 rounded-lg border border-border p-3">
              <Checkbox id="terms" checked={acceptTerms} onCheckedChange={(v) => setAcceptTerms(v === true)} />
              <Label htmlFor="terms" className="font-normal text-sm leading-snug cursor-pointer">
                I agree to the{" "}
                <Link to="/terms" className="text-primary underline" target="_blank">
                  Terms of Service
                </Link>{" "}
                and{" "}
                <Link to="/privacy" className="text-primary underline" target="_blank">
                  Privacy Policy
                </Link>
                . GST invoice is illustrative; confirm tax treatment with your CA for commercial use.
              </Label>
            </div>
          </div>

          <div>
            <Card className="border-border mb-4">
              <CardHeader>
                <CardTitle>Order Summary</CardTitle>
              </CardHeader>
              <CardContent className="space-y-2">
                {items.length === 0 ? (
                  <p className="text-sm text-muted-foreground py-2">Your cart is empty. Add products to place an order.</p>
                ) : (
                  items.map((item) => (
                    <div key={item.product_id} className="flex justify-between text-sm">
                      <span className="text-foreground">
                        {item.product?.name} × {item.quantity}
                      </span>
                      <span>₹{(item.product ? Number(item.product.price) * item.quantity : 0).toFixed(2)}</span>
                    </div>
                  ))
                )}
                <div className="border-t border-border pt-2 space-y-1">
                  <div className="flex justify-between text-sm">
                    <span className="text-muted-foreground">Total</span>
                    <span>₹{total.toFixed(2)}</span>
                  </div>
                  <div className="flex justify-between text-sm">
                    <span className="text-muted-foreground">Advance (pay now)</span>
                    <span className="font-medium text-primary">₹{advanceAmount.toFixed(2)}</span>
                  </div>
                  <div className="flex justify-between text-sm">
                    <span className="text-muted-foreground">Balance (at pickup)</span>
                    <span>₹{balanceAtPickup.toFixed(2)}</span>
                  </div>
                </div>
              </CardContent>
            </Card>
            {items.length === 0 ? (
              <>
                <Button asChild className="w-full gap-2 bg-primary hover:bg-primary/90 text-primary-foreground" size="lg">
                  <Link to="/cart">Go to Cart</Link>
                </Button>
                <Button asChild variant="outline" className="w-full mt-3" size="lg">
                  <Link to="/products">Browse Products</Link>
                </Button>
              </>
            ) : (
              <>
                <div className="text-sm text-muted-foreground mb-2">Pay advance via {paymentLabels[paymentMethod]}</div>
                <Button
                  className="w-full gap-2 bg-primary hover:bg-primary/90 text-primary-foreground font-semibold"
                  size="lg"
                  onClick={() => void handlePlaceOrder()}
                  disabled={placing}
                >
                  {placing ? <Loader2 className="w-4 h-4 animate-spin" /> : null}
                  Pay ₹{advanceAmount} to Reserve — ₹{total.toFixed(2)} total
                </Button>
                <Button asChild variant="outline" className="w-full mt-3">
                  <Link to="/cart">Back to Cart</Link>
                </Button>
              </>
            )}
          </div>
        </div>
      </div>

      <Dialog open={!!qrPayment} onOpenChange={(open) => !open && closeQrDialog()}>
        <DialogContent className="sm:max-w-md" onPointerDownOutside={(e) => e.preventDefault()}>
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <QrCode className="w-5 h-5 text-primary" />
              Scan to Pay
            </DialogTitle>
            <DialogDescription>
              Scan the QR code with GPay, PhonePe, Paytm or any UPI app. Payment status updates automatically.
            </DialogDescription>
          </DialogHeader>
          {qrPayment && (
            <div className="flex flex-col items-center gap-4 py-4">
              <div className="p-4 bg-white rounded-xl flex items-center justify-center min-w-[248px] min-h-[248px] border border-border">
                {qrPayment.imageUrl && !qrImageFailed ? (
                  <img
                    src={qrPayment.imageUrl}
                    alt="Razorpay UPI QR"
                    className="w-[220px] h-[220px] object-contain"
                    onError={() => setQrImageFailed(true)}
                  />
                ) : qrPayment.imageUrl ? (
                  <QRCodeSVG value={qrPayment.imageUrl} size={220} level="H" />
                ) : (
                  <p className="text-sm text-muted-foreground text-center px-2">No QR link returned. Use Card or check Edge Function logs.</p>
                )}
              </div>
              {qrPayment.imageUrl ? (
                <a href={qrPayment.imageUrl} target="_blank" rel="noopener noreferrer" className="text-xs text-primary hover:underline">
                  Open payment link (for mobile)
                </a>
              ) : null}
              <p className="text-2xl font-bold text-primary">₹{advanceAmount}</p>
              <div className="flex items-center gap-2 text-sm text-muted-foreground">
                <Loader2 className="w-4 h-4 animate-spin" />
                <span>Waiting for payment...</span>
              </div>
              <p className="text-xs text-muted-foreground text-center max-w-xs">
                QR expires in 15 minutes. On mobile? Open the payment link on another device to scan.
              </p>
              <Button variant="outline" onClick={closeQrDialog}>
                Cancel
              </Button>
            </div>
          )}
        </DialogContent>
      </Dialog>

      <Footer />
    </div>
  );
};

export default Checkout;
