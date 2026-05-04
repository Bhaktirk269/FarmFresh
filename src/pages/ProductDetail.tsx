import { useState, useEffect } from "react";
import { QRCodeSVG } from "qrcode.react";
import { useParams, Link, useLocation, useNavigate } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";
import { Textarea } from "@/components/ui/textarea";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
  DialogDescription,
} from "@/components/ui/dialog";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { ArrowLeft, MapPin, Phone, Mail, Clock, Lock, Crown, Star, MessageSquare, CheckCircle, Loader2, Droplets, Award, MapPinned, CalendarDays, ShoppingCart, CreditCard, Smartphone, Building2, QrCode, FileText, Heart } from "lucide-react";
import { toast } from "sonner";
import Navbar from "@/components/Navbar";
import { useCart } from "@/contexts/CartContext";
import Footer from "@/components/Footer";
import noProductImage from "@/assets/no-product-image.svg";
import { supabase } from "@/integrations/supabase/client";
import { getListingImageUrl, collectAllProductPhotoUrls, normalizeProductFeatures } from "@/lib/productListingImage";
import { getMaizeKarnatakaType, MAIZE_BUYER_TIPS } from "@/data/maizeKarnataka";
import { formatUnknownError } from "@/lib/formatUnknownError";
import { useAuth } from "@/hooks/useAuth";

interface Product {
  id: string;
  farmerId: string;
  farmerUuid: string;
  name: string;
  price: number;
  image: string;
  /** Raw `image_url` from DB (null when only category placeholder is used for hero) */
  listingImageUrl: string | null;
  category: string;
  farmerName: string;
  phone: string;
  email: string;
  location: string;
  expiresIn: string;
  negotiable: boolean;
  description: string;
  features: string[];
  quantity: string;
  grade?: string;
  moistureContent?: number;
  purity?: number;
  origin?: string;
  harvestDate?: string;
  upiId?: string;
  upiQrUrl?: string;
  bankHolderName?: string;
  bankAccountNumber?: string;
  bankIfsc?: string;
}

const getCategoryImage = (_category?: string) => noProductImage;

/** When category is "cereals", show product type from features (Wheat, Rice, etc.) */
function getDisplayCategory(category: string, features: string[] | null | undefined): string {
  if (category !== "cereals" || !features?.length) return category;
  const productType = features.find((f) => f.toLowerCase().startsWith("producttype:"));
  if (!productType) return category;
  const value = productType.split(":")[1]?.trim().toLowerCase();
  if (["wheat", "rice", "maize", "jowar", "ragi", "other"].includes(value)) return value;
  return category;
}

/** Listing media stored in `features` (prefix media*) — not shown as spec chips */
function parseProductMedia(features: string[]) {
  const galleryUrls = features.filter((f) => f.startsWith("mediaGallery:")).map((f) => f.slice("mediaGallery:".length));
  const videoUrl = features.find((f) => f.startsWith("mediaVideo:"))?.slice("mediaVideo:".length) ?? null;
  const pdfUrl = features.find((f) => f.startsWith("mediaPdf:"))?.slice("mediaPdf:".length) ?? null;
  const displayFeatures = features.filter((f) => !f.startsWith("media"));
  return { galleryUrls, videoUrl, pdfUrl, displayFeatures };
}

/** Format feature for display: spec/key:value style -> readable label */
function formatFeature(f: string): string {
  if (f.startsWith("spec:maizeType=")) {
    const id = f.slice("spec:maizeType=".length).trim();
    const t = getMaizeKarnatakaType(id);
    return t ? `Maize type: ${t.shortLabel}` : f;
  }
  if (f.startsWith("spec:") && f.includes("=")) {
    const rest = f.slice(5);
    const eq = rest.indexOf("=");
    const key = rest.slice(0, eq).replace(/-/g, " ");
    const val = rest.slice(eq + 1).replace(/-/g, " ");
    return `${key}: ${val}`;
  }
  if (f.startsWith("productType:") && f.length > 12) {
    const val = f.slice(12).replace(/-/g, " ");
    return `Product type: ${val.charAt(0).toUpperCase() + val.slice(1)}`;
  }
  if (f.startsWith("mappedCategories:") && f.length > 17) {
    return `Categories: ${f.slice(17).replace(/,/g, ", ")}`;
  }
  if (f.includes(":") && !f.startsWith("spec:")) {
    const idx = f.indexOf(":");
    const key = f.slice(0, idx).replace(/-/g, " ");
    const val = f.slice(idx + 1).replace(/-/g, " ");
    return `${key}: ${val}`;
  }
  return f;
}

const ProductDetail = () => {
  const { id } = useParams();
  const navigate = useNavigate();
  const location = useLocation();
  const { user } = useAuth();
  const { addToCart } = useCart();
  const [isPrime, setIsPrime] = useState(false);
  const [addingToCart, setAddingToCart] = useState(false);
  const [primeLoading, setPrimeLoading] = useState(false);
  const [feedback, setFeedback] = useState("");
  const [rating, setRating] = useState(0);
  const [feedbackLoading, setFeedbackLoading] = useState(false);
  const [product, setProduct] = useState<Product | null>(null);
  const [heroImage, setHeroImage] = useState<string>("");
  const [loading, setLoading] = useState(true);
  const [primePaymentOpen, setPrimePaymentOpen] = useState(false);
  const [autoAddAfterPrime, setAutoAddAfterPrime] = useState(false);
  const [paymentMethod, setPaymentMethod] = useState<"upi" | "card" | "netbanking">("upi");
  const [upiId, setUpiId] = useState("");
  const [isFavorite, setIsFavorite] = useState(false);
  const [favoriteRowId, setFavoriteRowId] = useState<string | null>(null);
  const [favoriteBusy, setFavoriteBusy] = useState(false);

  useEffect(() => {
    const fetchProduct = async () => {
      if (!id) return;
      
      const { data, error } = await supabase
        .from('products')
        .select(`
          *,
          farmers (
            id,
            farmer_display_id,
            full_name,
            contact_number,
            address,
            upi_id,
            upi_qr_url,
            bank_holder_name,
            bank_account_number,
            bank_ifsc
          )
        `)
        .eq('id', id)
        .maybeSingle();

      if (error || !data) {
        console.error('Error fetching product:', error);
        setLoading(false);
        return;
      }

      const farmer = data.farmers as {
        id: string;
        farmer_display_id: string;
        full_name: string;
        contact_number: string;
        address: string;
        upi_id?: string | null;
        upi_qr_url?: string | null;
        bank_holder_name?: string | null;
        bank_account_number?: string | null;
        bank_ifsc?: string | null;
      } | null;
      const expiresAt = new Date(data.expires_at);
      const now = new Date();
      const daysLeft = Math.ceil((expiresAt.getTime() - now.getTime()) / (1000 * 60 * 60 * 24));

      const feat = normalizeProductFeatures(data.features);
      const displayCategory = getDisplayCategory(data.category, feat);
      const mainImg = getListingImageUrl(data.image_url, feat, getCategoryImage(displayCategory));
      setProduct({
        id: data.id,
        farmerUuid: data.farmer_id,
        name: data.name,
        price: Number(data.price),
        image: mainImg,
        listingImageUrl: data.image_url ?? null,
        category: displayCategory,
        farmerId: farmer?.farmer_display_id || 'N/A',
        farmerName: farmer?.full_name || 'Unknown Farmer',
        phone: farmer?.contact_number || 'N/A',
        email: 'Contact via app',
        location: farmer?.address || 'N/A',
        expiresIn: `${daysLeft} days`,
        negotiable: data.is_negotiable || false,
        description: data.description || '',
        features: feat,
        quantity: `${data.quantity} ${data.unit} available`,
        grade: data.grade,
        moistureContent: data.moisture_content,
        purity: data.purity,
        origin: data.origin,
        harvestDate: data.harvest_date,
        upiId: farmer?.upi_id || undefined,
        upiQrUrl: farmer?.upi_qr_url || undefined,
        bankHolderName: farmer?.bank_holder_name || undefined,
        bankAccountNumber: farmer?.bank_account_number || undefined,
        bankIfsc: farmer?.bank_ifsc || undefined,
      });
      setHeroImage(mainImg);
      setLoading(false);
    };

    fetchProduct();
  }, [id]);

  // Check if current user already has Prime membership for this product's farmer
  useEffect(() => {
    if (!user || !product?.farmerUuid) return;
    const check = async () => {
      const { data } = await supabase
        .from("prime_memberships")
        .select("id")
        .eq("consumer_id", user.id)
        .eq("farmer_id", product.farmerUuid)
        .is("is_refunded", false)
        .maybeSingle();
      if (data) setIsPrime(true);
    };
    check();
  }, [user, product?.farmerUuid]);

  // If user came from listing "Add to cart" but needs Prime, open Prime modal.
  useEffect(() => {
    const st = location.state as { openPrime?: boolean; autoAddAfterPrime?: boolean } | null;
    if (!st?.openPrime) return;
    setAutoAddAfterPrime(Boolean(st.autoAddAfterPrime));
    if (!isPrime) setPrimePaymentOpen(true);
  }, [location.state, isPrime]);

  // If Prime becomes active and user intended to add to cart, do it and go to cart.
  useEffect(() => {
    if (!autoAddAfterPrime) return;
    if (!isPrime) return;
    if (!product?.id) return;
    let cancelled = false;
    void (async () => {
      const { error } = await addToCart(product.id, 1, {
        id: product.id,
        name: product.name,
        price: product.price,
        image_url: product.image,
        farmer_id: product.farmerUuid ?? "",
      });
      if (cancelled) return;
      if (!error) {
        toast.success("Added to cart");
        navigate("/cart");
      }
      setAutoAddAfterPrime(false);
    })();
    return () => {
      cancelled = true;
    };
  }, [autoAddAfterPrime, isPrime, product?.id, addToCart, navigate]);

  useEffect(() => {
    if (!user?.id || !product?.id) {
      setIsFavorite(false);
      setFavoriteRowId(null);
      return;
    }
    let cancelled = false;
    void (async () => {
      const { data } = await supabase
        .from("product_favorites")
        .select("id")
        .eq("user_id", user.id)
        .eq("product_id", product.id)
        .maybeSingle();
      if (cancelled) return;
      setFavoriteRowId(data?.id ?? null);
      setIsFavorite(!!data?.id);
    })();
    return () => {
      cancelled = true;
    };
  }, [user?.id, product?.id]);

  const toggleFavorite = async () => {
    if (!product?.id) return;
    if (!user) {
      toast.error("Sign in to save favourites");
      navigate("/login", { state: { from: `/product/${product.id}` } });
      return;
    }
    setFavoriteBusy(true);
    try {
      if (isFavorite && favoriteRowId) {
        const { error } = await supabase.from("product_favorites").delete().eq("id", favoriteRowId);
        if (error) throw error;
        setIsFavorite(false);
        setFavoriteRowId(null);
        toast.success("Removed from favourites");
      } else {
        const { data, error } = await supabase
          .from("product_favorites")
          .insert({ user_id: user.id, product_id: product.id })
          .select("id")
          .single();
        if (error) throw error;
        setFavoriteRowId(data.id);
        setIsFavorite(true);
        toast.success("Saved to favourites");
      }
    } catch (e) {
      const msg = formatUnknownError(e);
      const low = msg.toLowerCase();
      if (low.includes("product_favorites") || low.includes("does not exist") || low.includes("permission denied")) {
        toast.error("Favourites need the latest database update. Run the product_favorites migration in Supabase.");
      } else {
        toast.error(msg);
      }
    } finally {
      setFavoriteBusy(false);
    }
  };

  const openPrimePayment = () => {
    if (!user) {
      toast.error("Please sign in to become a Prime member.");
      return;
    }
    setUpiId("");
    setPaymentMethod("upi");
    setPrimePaymentOpen(true);
  };

  const handleConfirmPrimePayment = async () => {
    if (!user || !product?.farmerUuid) return;
    if (paymentMethod === "upi" && !upiId.trim()) {
      toast.error("Please enter your UPI ID.");
      return;
    }
    setPrimeLoading(true);
    try {
      const purchaseDeadline = new Date(Date.now() + 3 * 24 * 60 * 60 * 1000).toISOString();
      const { error } = await supabase.from("prime_memberships").insert({
        consumer_id: user.id,
        farmer_id: product.farmerUuid,
        amount_paid: 200,
        purchase_deadline: purchaseDeadline,
      });
      if (error) {
        if (error.message?.toLowerCase().includes("unique") || error.message?.toLowerCase().includes("duplicate")) {
          toast.success("You already have Prime access for this farmer.");
          setIsPrime(true);
        } else {
          toast.error("Could not complete payment. Please try again.");
        }
        return;
      }
      setPrimePaymentOpen(false);
      toast.success("Payment successful! Prime membership activated. Complete purchase within 3 days to get ₹100 toward your order.");
      setIsPrime(true);
    } finally {
      setPrimeLoading(false);
    }
  };

  const handleSubmitFeedback = async () => {
    if (!feedback?.trim() || rating === 0) {
      toast.error("Please provide rating and feedback");
      return;
    }
    if (!user) {
      toast.error("Please sign in to submit feedback.");
      return;
    }
    if (!product?.id) return;
    setFeedbackLoading(true);
    const { error } = await supabase.from("product_feedback").insert({
      product_id: product.id,
      consumer_id: user.id,
      rating,
      comment: feedback.trim(),
    });
    setFeedbackLoading(false);
    if (error) {
      toast.error("Could not submit feedback. Please try again.");
      return;
    }
    toast.success("Thank you for your feedback!");
    setFeedback("");
    setRating(0);
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-background">
        <Navbar />
        <div className="pt-24 pb-20 flex items-center justify-center">
          <Loader2 className="w-8 h-8 animate-spin text-primary" />
        </div>
        <Footer />
      </div>
    );
  }

  if (!product) {
    return (
      <div className="min-h-screen bg-background">
        <Navbar />
        <div className="pt-24 pb-20">
          <div className="container mx-auto px-4 text-center">
            <h1 className="text-2xl font-bold mb-4">Product Not Found</h1>
            <Link to="/products">
              <Button variant="outline">Back to Products</Button>
            </Link>
          </div>
        </div>
        <Footer />
      </div>
    );
  }

  const { videoUrl, pdfUrl, displayFeatures } = parseProductMedia(product.features);
  const allPhotoUrls = collectAllProductPhotoUrls(product.listingImageUrl, product.features);

  const maizeTypeFeature = displayFeatures.find((f) => f.startsWith("spec:maizeType="));
  const maizeTypeId = maizeTypeFeature?.slice("spec:maizeType=".length).trim() ?? "";
  const maizeKarnatakaDetail =
    product.category === "maize" && maizeTypeId ? getMaizeKarnatakaType(maizeTypeId) : undefined;
  const displayFeaturesWithoutMaizeType = maizeKarnatakaDetail
    ? displayFeatures.filter((f) => !f.startsWith("spec:maizeType="))
    : displayFeatures;

  return (
    <div className="min-h-screen bg-background">
      <Navbar />
      
      <div className="pt-24 pb-20">
        <div className="container mx-auto px-4">
          <Link to="/products" className="inline-flex items-center gap-2 text-muted-foreground hover:text-foreground mb-6 transition-colors">
            <ArrowLeft className="w-4 h-4" />
            Back to Products
          </Link>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
            {/* Product Image */}
            <div className="space-y-4">
              <div id="product-hero-image" className="aspect-square rounded-2xl overflow-hidden shadow-lg scroll-mt-24">
                <img src={heroImage || product.image} alt={product.name} className="w-full h-full object-cover" />
              </div>
              {allPhotoUrls.length > 1 && (
                <div className="flex gap-2 flex-wrap">
                  {allPhotoUrls.map((url) => (
                    <button
                      key={url}
                      type="button"
                      className="w-16 h-16 rounded-lg overflow-hidden border-2 border-transparent hover:border-primary data-[active=true]:border-primary transition-colors shrink-0"
                      data-active={heroImage === url || (!heroImage && url === allPhotoUrls[0])}
                      onClick={() => setHeroImage(url)}
                    >
                      <img src={url} alt="" className="w-full h-full object-cover" />
                    </button>
                  ))}
                </div>
              )}
              {videoUrl && (
                <video src={videoUrl} controls className="w-full rounded-xl max-h-64 bg-black" playsInline>
                </video>
              )}
              {pdfUrl && (
                <a
                  href={pdfUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-2 text-sm text-primary font-medium hover:underline"
                >
                  <FileText className="w-4 h-4" /> View product PDF
                </a>
              )}
              <div className="flex gap-2">
                <Badge variant="secondary" className="capitalize">{product.category}</Badge>
                {product.negotiable && <Badge variant="warning">Negotiable</Badge>}
                <Badge variant="outline" className="flex items-center gap-1">
                  <Clock className="w-3 h-3" /> {product.expiresIn}
                </Badge>
              </div>
            </div>

            {/* Product Info */}
            <div className="space-y-6">
              <div>
                <h1 className="font-serif text-4xl font-bold text-foreground mb-2">{product.name}</h1>
                <p className="text-3xl font-bold text-primary">₹{product.price}<span className="text-lg font-normal text-muted-foreground">/kg</span></p>
                <div className="flex flex-wrap items-center gap-2 mt-4">
                  <Button
                    className="gap-2"
                    size="lg"
                    disabled={addingToCart}
                    onClick={async () => {
                      if (!product?.id) return;
                      if (!user) {
                        toast.error("Please sign in to add to cart.");
                        navigate("/login", { state: { from: `/product/${product.id}` } });
                        return;
                      }
                      if (!isPrime) {
                        toast.error("Prime membership required. Pay Prime to add this farmer's products to cart.");
                        setAutoAddAfterPrime(true);
                        setPrimePaymentOpen(true);
                        return;
                      }
                      setAddingToCart(true);
                      const { error } = await addToCart(product.id, 1, {
                        id: product.id,
                        name: product.name,
                        price: product.price,
                        image_url: product.image,
                        farmer_id: product.farmerUuid ?? "",
                      });
                      setAddingToCart(false);
                      if (!error) {
                        toast.success("Added to cart");
                      }
                    }}
                  >
                    {addingToCart ? <Loader2 className="w-4 h-4 animate-spin" /> : <ShoppingCart className="w-4 h-4" />}
                    Add to Cart
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    size="lg"
                    className="gap-2"
                    disabled={favoriteBusy}
                    onClick={() => void toggleFavorite()}
                    aria-pressed={isFavorite}
                    title={isFavorite ? "Remove from favourites" : "Save to favourites"}
                  >
                    {favoriteBusy ? (
                      <Loader2 className="w-4 h-4 animate-spin" />
                    ) : (
                      <Heart className={`w-4 h-4 ${isFavorite ? "fill-primary text-primary" : ""}`} />
                    )}
                    {isFavorite ? "Saved" : "Save"}
                  </Button>
                </div>
              </div>

              <p className="text-muted-foreground">{product.description}</p>

              {allPhotoUrls.length > 0 && (
                <div>
                  <h3 className="font-semibold mb-2">Product photos</h3>
                  <p className="text-xs text-muted-foreground mb-3">All images from this listing — click to preview in the gallery on the left.</p>
                  <div className="grid grid-cols-3 sm:grid-cols-4 gap-2">
                    {allPhotoUrls.map((url) => (
                      <button
                        key={url}
                        type="button"
                        onClick={() => {
                          setHeroImage(url);
                          document.getElementById("product-hero-image")?.scrollIntoView({ behavior: "smooth", block: "start" });
                        }}
                        className="aspect-square rounded-lg overflow-hidden border-2 border-border bg-muted hover:border-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                      >
                        <img src={url} alt={`${product.name} — photo`} className="w-full h-full object-cover" />
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {displayFeaturesWithoutMaizeType.length > 0 && (
              <div>
                <h3 className="font-semibold mb-2">Features</h3>
                <div className="flex flex-col gap-2">
                  {displayFeaturesWithoutMaizeType.map((feature: string, idx: number) => (
                    <Badge key={idx} variant="outline" className="flex items-center gap-1 w-fit">
                      <CheckCircle className="w-3 h-3 text-success" /> {formatFeature(feature)}
                    </Badge>
                  ))}
                </div>
              </div>
              )}

              {maizeKarnatakaDetail && (
                <Card className="border-amber-200/80 dark:border-amber-900/50 bg-amber-50/20 dark:bg-amber-950/15">
                  <CardHeader className="pb-2">
                    <CardTitle className="font-serif text-lg flex flex-wrap items-center gap-2">
                      <span>{maizeKarnatakaDetail.emoji} {maizeKarnatakaDetail.title}</span>
                      <Badge variant="secondary" className="font-sans text-xs font-normal">
                        {maizeKarnatakaDetail.typeSummary}
                      </Badge>
                    </CardTitle>
                    <CardDescription>{maizeKarnatakaDetail.primaryUse}</CardDescription>
                  </CardHeader>
                  <CardContent className="space-y-4">
                    <Table>
                      <TableHeader>
                        <TableRow>
                          <TableHead className="w-[40%]">Feature</TableHead>
                          <TableHead>Details</TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {maizeKarnatakaDetail.table.map((row) => (
                          <TableRow key={`${maizeKarnatakaDetail.id}-${row.feature}`}>
                            <TableCell className="font-medium text-sm">{row.feature}</TableCell>
                            <TableCell className="text-sm text-muted-foreground">{row.details}</TableCell>
                          </TableRow>
                        ))}
                      </TableBody>
                    </Table>
                    <p className="text-sm">
                      <span className="font-medium text-foreground">Typical buyers: </span>
                      <span className="text-muted-foreground">{maizeKarnatakaDetail.buyers}</span>
                    </p>
                    <div className="rounded-md border border-dashed border-amber-200/60 dark:border-amber-900/40 p-3 bg-background/80">
                      <p className="text-xs font-medium text-foreground mb-2">Buyer selection tips</p>
                      <ul className="text-xs text-muted-foreground space-y-1 list-disc list-inside">
                        {MAIZE_BUYER_TIPS.map((tip) => (
                          <li key={tip}>{tip}</li>
                        ))}
                      </ul>
                    </div>
                  </CardContent>
                </Card>
              )}

              {/* Product Specifications */}
              {(product.grade || product.moistureContent || product.purity || product.origin || product.harvestDate) && (
                <Card>
                  <CardHeader className="pb-3">
                    <CardTitle className="font-serif text-lg">Product Specifications</CardTitle>
                  </CardHeader>
                  <CardContent>
                    <div className="grid grid-cols-2 gap-4">
                      {product.grade && (
                        <div className="flex items-center gap-2">
                          <Award className="w-4 h-4 text-primary" />
                          <div>
                            <p className="text-xs text-muted-foreground">Grade</p>
                            <p className="font-medium capitalize">{product.grade.replace('-', ' ')}</p>
                          </div>
                        </div>
                      )}
                      {product.moistureContent && (
                        <div className="flex items-center gap-2">
                          <Droplets className="w-4 h-4 text-primary" />
                          <div>
                            <p className="text-xs text-muted-foreground">Moisture</p>
                            <p className="font-medium">{product.moistureContent}%</p>
                          </div>
                        </div>
                      )}
                      {product.purity && (
                        <div className="flex items-center gap-2">
                          <CheckCircle className="w-4 h-4 text-primary" />
                          <div>
                            <p className="text-xs text-muted-foreground">Purity</p>
                            <p className="font-medium">{product.purity}%</p>
                          </div>
                        </div>
                      )}
                      {product.origin && (
                        <div className="flex items-center gap-2">
                          <MapPinned className="w-4 h-4 text-primary" />
                          <div>
                            <p className="text-xs text-muted-foreground">Origin</p>
                            <p className="font-medium">{product.origin}</p>
                          </div>
                        </div>
                      )}
                      {product.harvestDate && (
                        <div className="flex items-center gap-2 col-span-2">
                          <CalendarDays className="w-4 h-4 text-primary" />
                          <div>
                            <p className="text-xs text-muted-foreground">Harvest Date</p>
                            <p className="font-medium">{new Date(product.harvestDate).toLocaleDateString()}</p>
                          </div>
                        </div>
                      )}
                    </div>
                  </CardContent>
                </Card>
              )}

              <div className="text-sm text-muted-foreground">
                <p><strong>Farmer ID:</strong> {product.farmerId}</p>
              </div>

              {/* Pay Farmer Directly - like Amazon (visible to all buyers) */}
              {(product.upiId || product.upiQrUrl || product.bankAccountNumber) && (
                <Card className="border-primary/20 bg-primary/5">
                  <CardHeader>
                    <CardTitle className="font-serif flex items-center gap-2 text-lg">
                      <QrCode className="w-5 h-5 text-primary" />
                      Pay Farmer Directly
                    </CardTitle>
                    <p className="text-sm text-muted-foreground">
                      Scan QR or use bank details to pay {product.farmerName} — like Amazon, pay the farmer directly
                    </p>
                  </CardHeader>
                  <CardContent className="space-y-4">
                    {(product.upiQrUrl || product.upiId) && (
                      <div className="flex flex-col sm:flex-row items-start gap-4">
                        {product.upiQrUrl ? (
                          <div className="p-3 bg-white rounded-lg shrink-0">
                            <img src={product.upiQrUrl} alt="UPI QR" className="w-40 h-40 object-contain" />
                          </div>
                        ) : product.upiId ? (
                          <div className="p-3 bg-white rounded-lg shrink-0">
                            <QRCodeSVG
                              value={`upi://pay?pa=${encodeURIComponent(product.upiId)}&pn=${encodeURIComponent(product.farmerName)}`}
                              size={160}
                              level="H"
                            />
                          </div>
                        ) : null}
                        <div className="flex-1">
                          <p className="text-sm font-medium text-foreground">UPI Payment</p>
                          {product.upiId && (
                            <p className="text-sm text-muted-foreground font-mono mt-1">{product.upiId}</p>
                          )}
                          <p className="text-xs text-muted-foreground mt-2">
                            Scan with GPay, PhonePe, Paytm. Enter amount as per your order.
                          </p>
                        </div>
                      </div>
                    )}
                    {(product.bankAccountNumber || product.bankIfsc) && (
                      <div className="rounded-lg border border-border p-4 space-y-2">
                        <p className="text-sm font-medium text-foreground flex items-center gap-2">
                          <Building2 className="w-4 h-4" /> Bank Transfer (NEFT/IMPS)
                        </p>
                        {product.bankHolderName && (
                          <p className="text-sm"><span className="text-muted-foreground">Name:</span> {product.bankHolderName}</p>
                        )}
                        {product.bankAccountNumber && (
                          <p className="text-sm font-mono"><span className="text-muted-foreground">Account:</span> {product.bankAccountNumber}</p>
                        )}
                        {product.bankIfsc && (
                          <p className="text-sm font-mono"><span className="text-muted-foreground">IFSC:</span> {product.bankIfsc}</p>
                        )}
                      </div>
                    )}
                  </CardContent>
                </Card>
              )}

              {/* Prime Payment Dialog */}
              <Dialog open={primePaymentOpen} onOpenChange={setPrimePaymentOpen}>
                <DialogContent className="sm:max-w-md">
                  <DialogHeader>
                    <DialogTitle className="font-serif flex items-center gap-2">
                      <Crown className="w-5 h-5 text-secondary" /> Pay for Prime Membership
                    </DialogTitle>
                    <DialogDescription>
                      ₹200 one-time. ₹100 will be added to your product cost when you buy from this farmer.
                    </DialogDescription>
                  </DialogHeader>
                  <div className="space-y-4 py-2">
                    <div className="rounded-lg border border-border bg-muted/30 p-4 flex items-center justify-between">
                      <span className="text-muted-foreground">Amount to pay</span>
                      <span className="text-2xl font-bold text-primary">₹200</span>
                    </div>
                    <div className="space-y-3">
                      <Label>Payment method</Label>
                      <RadioGroup value={paymentMethod} onValueChange={(v) => setPaymentMethod(v as "upi" | "card" | "netbanking")} className="grid gap-3">
                        <div className="flex items-center space-x-2 rounded-lg border border-border p-3 hover:bg-muted/30">
                          <RadioGroupItem value="upi" id="pay-upi" />
                          <Label htmlFor="pay-upi" className="flex-1 flex items-center gap-2 cursor-pointer">
                            <Smartphone className="w-4 h-4" /> UPI (GPay, PhonePe, etc.)
                          </Label>
                        </div>
                        <div className="flex items-center space-x-2 rounded-lg border border-border p-3 hover:bg-muted/30">
                          <RadioGroupItem value="card" id="pay-card" />
                          <Label htmlFor="pay-card" className="flex-1 flex items-center gap-2 cursor-pointer">
                            <CreditCard className="w-4 h-4" /> Debit / Credit Card
                          </Label>
                        </div>
                        <div className="flex items-center space-x-2 rounded-lg border border-border p-3 hover:bg-muted/30">
                          <RadioGroupItem value="netbanking" id="pay-net" />
                          <Label htmlFor="pay-net" className="flex-1 flex items-center gap-2 cursor-pointer">
                            <Building2 className="w-4 h-4" /> Net Banking
                          </Label>
                        </div>
                      </RadioGroup>
                    </div>
                    {paymentMethod === "upi" && (
                      <div className="space-y-2">
                        <Label htmlFor="upi-id">UPI ID</Label>
                        <Input
                          id="upi-id"
                          placeholder="e.g. name@upi"
                          value={upiId}
                          onChange={(e) => setUpiId(e.target.value)}
                        />
                      </div>
                    )}
                    {(paymentMethod === "card" || paymentMethod === "netbanking") && (
                      <p className="text-sm text-muted-foreground">
                        You will be redirected to a secure payment page to complete the transaction.
                      </p>
                    )}
                  </div>
                  <DialogFooter>
                    <Button variant="outline" onClick={() => setPrimePaymentOpen(false)} disabled={primeLoading}>
                      Cancel
                    </Button>
                    <Button variant="warm" onClick={handleConfirmPrimePayment} disabled={primeLoading} className="gap-2">
                      {primeLoading ? <Loader2 className="w-4 h-4 animate-spin" /> : null}
                      Pay ₹200
                    </Button>
                  </DialogFooter>
                </DialogContent>
              </Dialog>

              {/* Farmer Details Card */}
              <Card className={!isPrime ? "relative overflow-hidden" : ""}>
                {!isPrime && (
                  <div className="absolute inset-0 bg-background/80 backdrop-blur-sm z-10 flex flex-col items-center justify-center p-6 text-center">
                    <Lock className="w-12 h-12 text-muted-foreground mb-4" />
                    <h3 className="font-serif font-semibold text-xl mb-2">Farmer Details Locked</h3>
                    <p className="text-sm text-muted-foreground mb-4">Become a Prime member to unlock full contact details</p>
                    <Button variant="warm" onClick={openPrimePayment}>
                      <Crown className="w-4 h-4" /> Unlock for ₹200
                    </Button>
                    <p className="text-xs text-muted-foreground mt-2">Get ₹100 back after purchase</p>
                  </div>
                )}
                <CardHeader>
                  <CardTitle className="font-serif flex items-center gap-2">
                    <Crown className="w-5 h-5 text-secondary" /> Farmer Details
                  </CardTitle>
                </CardHeader>
                <CardContent className="space-y-3">
                  <div className="flex items-center gap-3">
                    <div className="w-12 h-12 rounded-full bg-primary/10 flex items-center justify-center">
                      <span className="text-lg font-bold text-primary">{product.farmerName.charAt(0)}</span>
                    </div>
                    <div>
                      <p className="font-semibold">{product.farmerName}</p>
                      <p className="text-sm text-muted-foreground">Verified Farmer</p>
                    </div>
                  </div>
                  <div className="flex items-center gap-2 text-sm">
                    <MapPin className="w-4 h-4 text-muted-foreground" />
                    <span>{product.location}</span>
                  </div>
                  <div className="flex items-center gap-2 text-sm">
                    <Phone className="w-4 h-4 text-muted-foreground" />
                    <span>{product.phone}</span>
                  </div>
                  <div className="flex items-center gap-2 text-sm">
                    <Mail className="w-4 h-4 text-muted-foreground" />
                    <span>{product.email}</span>
                  </div>
                  {isPrime && (
                    <div className="pt-4 border-t border-border">
                      <p className="text-sm text-success flex items-center gap-2 mb-3">
                        <CheckCircle className="w-4 h-4" /> Prime access active - Complete purchase within 3 days
                      </p>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                        <Button asChild variant="outline" className="w-full">
                          <a href={`tel:${String(product.phone || "").replace(/\\s+/g, "")}`}>
                            <Phone className="w-4 h-4" /> Call now
                          </a>
                        </Button>
                        <Button asChild variant="hero" className="w-full">
                          <Link to={`/product/${product.id}/enquiry`}>
                            <MessageSquare className="w-4 h-4" /> Contact Farmer
                          </Link>
                        </Button>
                      </div>
                    </div>
                  )}
                </CardContent>
              </Card>

              {/* Feedback Section */}
              {isPrime && (
                <Card>
                  <CardHeader>
                    <CardTitle className="font-serif text-lg">Leave Feedback</CardTitle>
                  </CardHeader>
                  <CardContent className="space-y-4">
                    <div>
                      <p className="text-sm font-medium mb-2">Rating</p>
                      <div className="flex gap-1">
                        {[1, 2, 3, 4, 5].map((star) => (
                          <button
                            key={star}
                            onClick={() => setRating(star)}
                            className="transition-colors"
                          >
                            <Star
                              className={`w-6 h-6 ${
                                star <= rating ? "text-warning fill-warning" : "text-muted-foreground"
                              }`}
                            />
                          </button>
                        ))}
                      </div>
                    </div>
                    <Textarea
                      placeholder="Share your experience with this product and farmer..."
                      value={feedback}
                      onChange={(e) => setFeedback(e.target.value)}
                      rows={3}
                    />
<Button variant="default" onClick={handleSubmitFeedback} disabled={feedbackLoading}>
                        {feedbackLoading ? <Loader2 className="w-4 h-4 animate-spin" /> : null} Submit Feedback
                    </Button>
                  </CardContent>
                </Card>
              )}
            </div>
          </div>
        </div>
      </div>

      <Footer />
    </div>
  );
};

export default ProductDetail;
