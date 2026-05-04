import { useState, useEffect } from "react";
import { useParams, Link } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  ArrowLeft,
  MapPin,
  Phone,
  Mail,
  CheckCircle,
  Loader2,
  Send,
  MessageSquare,
} from "lucide-react";
import { toast } from "sonner";
import Navbar from "@/components/Navbar";
import Footer from "@/components/Footer";
import { supabase } from "@/integrations/supabase/client";
import cerealsImage from "@/assets/cereals.jpg";
import { getListingImageUrl, normalizeProductFeatures } from "@/lib/productListingImage";
import { QUANTITY_UNITS } from "@/data/productSpecsOptions";

const getCategoryImage = (_category?: string) => cerealsImage;

function formatFeature(f: string): string {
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
  return f.replace(/-/g, " ");
}

interface ProductEnquiryData {
  id: string;
  farmerId: string;
  farmerUuid: string;
  name: string;
  price: number;
  image: string;
  category: string;
  farmerName: string;
  phone: string;
  email: string;
  location: string;
  gstNumber: string | null;
  description: string;
  features: string[];
  quantity: string;
  unit: string;
  grade?: string | null;
  moistureContent?: number | null;
  purity?: number | null;
  origin?: string | null;
  harvestDate?: string | null;
  negotiable?: boolean;
}

const ProductEnquiry = () => {
  const { id } = useParams();
  const [product, setProduct] = useState<ProductEnquiryData | null>(null);
  const [loading, setLoading] = useState(true);
  const [quantity, setQuantity] = useState("");
  const [unit, setUnit] = useState("kg");
  const [message, setMessage] = useState("");
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    const fetchProduct = async () => {
      if (!id) return;

      const { data, error } = await supabase
        .from("products")
        .select(
          `
          *,
          farmers (
            id,
            farmer_display_id,
            full_name,
            contact_number,
            address,
            gst_number
          )
        `
        )
        .eq("id", id)
        .maybeSingle();

      if (error || !data) {
        console.error("Error fetching product:", error);
        setLoading(false);
        return;
      }

      const farmer = data.farmers as {
        id: string;
        farmer_display_id: string;
        full_name: string;
        contact_number: string;
        address: string;
        gst_number: string | null;
      } | null;

      const feat = normalizeProductFeatures(data.features);
      setProduct({
        id: data.id,
        farmerUuid: data.farmer_id,
        name: data.name,
        price: Number(data.price),
        image: getListingImageUrl(data.image_url, feat, getCategoryImage(data.category)),
        category: data.category,
        farmerId: farmer?.farmer_display_id || "N/A",
        farmerName: farmer?.full_name || "Unknown Farmer",
        phone: farmer?.contact_number || "N/A",
        email: "Contact via app",
        location: farmer?.address || "N/A",
        gstNumber: farmer?.gst_number ?? null,
        description: data.description || "",
        features: feat,
        quantity: data.quantity,
        unit: data.unit,
        grade: data.grade,
        moistureContent: data.moisture_content,
        purity: data.purity,
        origin: data.origin,
        harvestDate: data.harvest_date,
        negotiable: data.is_negotiable || false,
      });
      setLoading(false);
    };

    fetchProduct();
  }, [id]);

  const handleSubmitRequirement = async () => {
    const q = quantity.trim();
    if (!q || isNaN(Number(q)) || Number(q) <= 0) {
      toast.error("Please enter a valid quantity.");
      return;
    }
    if (!product?.farmerUuid) {
      toast.error("Unable to send enquiry.");
      return;
    }

    const unitLabel = QUANTITY_UNITS.find((u) => u.value === unit)?.label || unit;
    const requirementText = `Quantity: ${q} ${unitLabel}${message.trim() ? `\n\n${message.trim()}` : ""}`;

    setSubmitting(true);
    try {
      const {
        data: { user },
      } = await supabase.auth.getUser();
      const { error } = await supabase.from("enquiries").insert({
        product_id: product.id,
        farmer_id: product.farmerUuid,
        consumer_id: user?.id ?? null,
        guest_email: user?.email ?? null,
        message: requirementText,
      });
      if (error) throw error;
      toast.success("Requirement submitted! The farmer will get back to you.");
      setQuantity("");
      setMessage("");
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "Failed to submit requirement."
      );
    } finally {
      setSubmitting(false);
    }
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

  const displayFeatures = (product.features || []).filter((f) => typeof f === "string" && !f.startsWith("media"));

  return (
    <div className="min-h-screen bg-background">
      <Navbar />

      <div className="pt-24 pb-20">
        <div className="container mx-auto px-4 max-w-6xl">
          {/* Breadcrumb */}
          <nav className="flex items-center gap-2 text-sm text-muted-foreground mb-6">
            <Link to="/products" className="hover:text-foreground">
              Products
            </Link>
            <span>/</span>
            <span className="capitalize">{product.category}</span>
            <span>/</span>
            <span className="text-foreground truncate max-w-[200px]">
              {product.name}
            </span>
          </nav>

          <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
            {/* Main: Product + Enquiry + Specs + Description */}
            <div className="lg:col-span-2 space-y-6">
              {/* Product title & price */}
              <div>
                <h1 className="font-serif text-2xl md:text-3xl font-bold text-foreground mb-2">
                  {product.name}
                </h1>
                <p className="text-2xl font-bold text-primary">
                  ₹{product.price}
                  <span className="text-base font-normal text-muted-foreground">
                    /Kg
                  </span>
                </p>
                <Link
                  to={`/product/${product.id}`}
                  className="text-sm text-primary hover:underline mt-1 inline-block"
                >
                  Get Latest Price / View full details
                </Link>
              </div>

              {/* Enquiry / Submit Requirement */}
              <Card>
                <CardHeader>
                  <CardTitle className="text-lg">Submit your requirement</CardTitle>
                </CardHeader>
                <CardContent className="space-y-4">
                  <div className="flex flex-wrap gap-3 items-end">
                    <div className="space-y-2 min-w-[140px]">
                      <Label htmlFor="enquiry-quantity">Enter Quantity</Label>
                      <Input
                        id="enquiry-quantity"
                        type="number"
                        min="0"
                        step="any"
                        placeholder="e.g. 5"
                        value={quantity}
                        onChange={(e) => setQuantity(e.target.value)}
                        className="w-full"
                      />
                    </div>
                    <div className="space-y-2 min-w-[120px]">
                      <Label>Unit</Label>
                      <Select value={unit} onValueChange={setUnit}>
                        <SelectTrigger>
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          {QUANTITY_UNITS.map((u) => (
                            <SelectItem key={u.value} value={u.value}>
                              {u.label}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>
                    <Button
                      onClick={handleSubmitRequirement}
                      disabled={submitting}
                      className="bg-teal-600 hover:bg-teal-700 text-white gap-2"
                    >
                      {submitting ? (
                        <Loader2 className="w-4 h-4 animate-spin" />
                      ) : (
                        <Send className="w-4 h-4" />
                      )}
                      Submit Requirement
                    </Button>
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="enquiry-message">Additional message (optional)</Label>
                    <Textarea
                      id="enquiry-message"
                      placeholder="e.g. Delivery timeline, packaging preference..."
                      value={message}
                      onChange={(e) => setMessage(e.target.value)}
                      rows={3}
                      className="resize-none"
                    />
                  </div>
                </CardContent>
              </Card>

              {/* Product specifications */}
              {(product.grade ||
                product.moistureContent != null ||
                product.purity != null ||
                product.origin ||
                product.harvestDate ||
                displayFeatures.length > 0) && (
                <Card>
                  <CardHeader className="pb-3">
                    <CardTitle className="font-serif text-lg">
                      Product Specifications
                    </CardTitle>
                  </CardHeader>
                  <CardContent>
                    <dl className="grid grid-cols-2 gap-x-4 gap-y-2 text-sm">
                      {product.grade && (
                        <>
                          <dt className="text-muted-foreground">Brand / Grade</dt>
                          <dd className="font-medium capitalize">
                            {product.grade.replace(/-/g, " ")}
                          </dd>
                        </>
                      )}
                      {product.quantity && product.unit && (
                        <>
                          <dt className="text-muted-foreground">Packaging / Quantity</dt>
                          <dd className="font-medium">
                            {product.quantity} {product.unit}
                          </dd>
                        </>
                      )}
                      {product.origin && (
                        <>
                          <dt className="text-muted-foreground">Region of Origin</dt>
                          <dd className="font-medium">{product.origin}</dd>
                        </>
                      )}
                      {product.moistureContent != null && (
                        <>
                          <dt className="text-muted-foreground">Moisture</dt>
                          <dd className="font-medium">{product.moistureContent}%</dd>
                        </>
                      )}
                      {product.purity != null && (
                        <>
                          <dt className="text-muted-foreground">Purity</dt>
                          <dd className="font-medium">{product.purity}%</dd>
                        </>
                      )}
                      {product.harvestDate && (
                        <>
                          <dt className="text-muted-foreground">Harvest</dt>
                          <dd className="font-medium">
                            {new Date(product.harvestDate).toLocaleDateString()}
                          </dd>
                        </>
                      )}
                    </dl>

                    {displayFeatures.length > 0 && (
                      <div className="mt-4 pt-4 border-t border-border">
                        <p className="text-xs text-muted-foreground mb-2">Additional features</p>
                        <div className="flex flex-wrap gap-2">
                          {displayFeatures.map((f, idx) => (
                            <span
                              key={`${f}-${idx}`}
                              className="inline-flex items-center rounded-full border border-border bg-muted px-2.5 py-1 text-xs text-foreground"
                            >
                              {formatFeature(f)}
                            </span>
                          ))}
                        </div>
                      </div>
                    )}
                  </CardContent>
                </Card>
              )}

              {/* Product description */}
              {product.description && (
                <Card>
                  <CardHeader className="pb-3">
                    <CardTitle className="font-serif text-lg">
                      Product Description
                    </CardTitle>
                  </CardHeader>
                  <CardContent>
                    <p className="text-muted-foreground text-sm">
                      {product.description}
                    </p>
                  </CardContent>
                </Card>
              )}
            </div>

            {/* Sidebar: Supplier (Farmer) card + Image */}
            <div className="space-y-6">
              {/* Supplier card */}
              <Card>
                <CardHeader>
                  <CardTitle className="font-serif text-lg flex items-center gap-2">
                    {product.farmerName}
                  </CardTitle>
                </CardHeader>
                <CardContent className="space-y-3">
                  {product.gstNumber && (
                    <p className="text-sm flex items-center gap-2 text-green-700 dark:text-green-400">
                      <CheckCircle className="w-4 h-4 shrink-0" />
                      GST — {product.gstNumber}
                    </p>
                  )}
                  <p className="text-sm text-muted-foreground flex items-center gap-2">
                    <CheckCircle className="w-4 h-4 shrink-0 text-primary" />
                    Verified supplier · Farm Fresh Connect
                  </p>
                  <div className="flex flex-col gap-2 pt-2">
                    <a href={`tel:${product.phone}`}>
                      <Button className="w-full gap-2 bg-green-600 hover:bg-green-700 text-white">
                        <Phone className="w-4 h-4" />
                        Call Now
                      </Button>
                    </a>
                    <Link to={`/product/${product.id}`}>
                      <Button variant="outline" className="w-full gap-2 border-teal-600 text-teal-600 hover:bg-teal-50 dark:hover:bg-teal-950/30">
                        <MessageSquare className="w-4 h-4" />
                        Contact Supplier
                      </Button>
                    </Link>
                  </div>
                  <div className="pt-3 border-t border-border space-y-1 text-xs text-muted-foreground">
                    <p className="flex items-center gap-1">
                      <MapPin className="w-3.5 h-3.5 shrink-0" />
                      {product.location}
                    </p>
                    <p className="flex items-center gap-1">
                      <Mail className="w-3.5 h-3.5 shrink-0" />
                      {product.email}
                    </p>
                  </div>
                </CardContent>
              </Card>

              {/* Product image */}
              <div className="rounded-xl overflow-hidden border border-border shadow-md">
                <img
                  src={product.image}
                  alt={product.name}
                  className="w-full aspect-square object-cover"
                />
              </div>
            </div>
          </div>

          <Link
            to="/products"
            className="inline-flex items-center gap-2 text-muted-foreground hover:text-foreground mt-8 transition-colors"
          >
            <ArrowLeft className="w-4 h-4" />
            Back to Products
          </Link>
        </div>
      </div>

      <Footer />
    </div>
  );
};

export default ProductEnquiry;
