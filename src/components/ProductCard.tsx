import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Lock, MapPin, Star, CheckCircle, ShoppingCart, Heart, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { useCart } from "@/contexts/CartContext";
import { useAuth } from "@/hooks/useAuth";
import { supabase } from "@/integrations/supabase/client";
import { formatUnknownError } from "@/lib/formatUnknownError";
import noProductImage from "@/assets/no-product-image.svg";

/** Format feature for display: spec/key:value style -> readable label */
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
  return f;
}

interface ProductCardProps {
  id: string;
  name: string;
  price: number;
  image: string;
  category: string;
  farmerId: string;
  farmerUuid?: string;
  farmerName?: string;
  location?: string;
  hasGst?: boolean;
  expiresIn?: string;
  negotiable?: boolean;
  isPrime?: boolean;
  features?: string[];
  grade?: string | null;
  moistureContent?: number | null;
  purity?: number | null;
  origin?: string | null;
  harvestDate?: string | null;
  description?: string | null;
  /** Favourite row id from parent (batch-loaded); null if not saved */
  favoriteRowId?: string | null;
  onFavoriteRowChange?: (productId: string, favoriteRowId: string | null) => void;
}

const ProductCard = ({
  id,
  name,
  price,
  image,
  category,
  farmerId,
  farmerUuid,
  farmerName,
  location,
  hasGst = false,
  expiresIn,
  negotiable = false,
  isPrime = false,
  features = [],
  grade,
  moistureContent,
  purity,
  origin,
  harvestDate,
  description,
  favoriteRowId = null,
  onFavoriteRowChange,
}: ProductCardProps) => {
  const navigate = useNavigate();
  const { user } = useAuth();
  const { addToCart } = useCart();
  const [addingToCart, setAddingToCart] = useState(false);
  const [favoriteBusy, setFavoriteBusy] = useState(false);

  const toggleFavorite = async (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    if (!user) {
      toast.error("Sign in to save favourites");
      navigate("/login", { state: { from: "/products" } });
      return;
    }
    setFavoriteBusy(true);
    try {
      if (favoriteRowId) {
        const { error } = await supabase.from("product_favorites").delete().eq("id", favoriteRowId);
        if (error) throw error;
        onFavoriteRowChange?.(id, null);
        toast.success("Removed from favourites");
      } else {
        const { data, error } = await supabase
          .from("product_favorites")
          .insert({ user_id: user.id, product_id: id })
          .select("id")
          .single();
        if (error) throw error;
        onFavoriteRowChange?.(id, data.id);
        toast.success("Saved to favourites");
      }
    } catch (err) {
      const msg = formatUnknownError(err);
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

  const hasSpecs = grade || moistureContent != null || purity != null || origin || harvestDate;
  const visibleFeatures = features.filter((f) => !f.startsWith("media"));
  const hasFeatures = visibleFeatures.length > 0;
  const showFeatures = hasFeatures || hasSpecs;

  return (
    <>
      <Card className="group overflow-hidden hover:shadow-lg transition-all duration-300 hover:-translate-y-1 bg-gradient-card">
        <div className="relative aspect-square overflow-hidden">
          <img
            key={`${id}:${image}`}
            src={image || noProductImage}
            alt={name}
            className="w-full h-full object-cover transition-transform duration-500 group-hover:scale-110"
          />
          {/* Price tag - top left */}
          <div className="absolute top-3 left-3 flex flex-col gap-2">
            <div className="bg-muted/95 backdrop-blur border border-border text-foreground font-bold px-2 py-1 rounded text-sm shadow-sm">
              ₹{price}/kg
            </div>
            <div className="flex flex-wrap gap-1">
              <Badge variant="secondary" className="capitalize text-xs">{category}</Badge>
              {negotiable && <Badge variant="outline" className="text-xs">Negotiable</Badge>}
            </div>
          </div>
          <button
            type="button"
            onClick={(e) => void toggleFavorite(e)}
            disabled={favoriteBusy}
            className="absolute top-3 right-3 z-10 flex h-9 w-9 items-center justify-center rounded-full border border-border bg-background/90 shadow-sm backdrop-blur-sm transition-colors hover:bg-background disabled:opacity-60"
            title={favoriteRowId ? "Remove from favourites" : "Save to favourites"}
            aria-label={favoriteRowId ? "Remove from favourites" : "Save to favourites"}
            aria-pressed={!!favoriteRowId}
          >
            {favoriteBusy ? (
              <Loader2 className="h-4 w-4 animate-spin text-muted-foreground" />
            ) : (
              <Heart className={`h-4 w-4 ${favoriteRowId ? "fill-primary text-primary" : "text-foreground"}`} />
            )}
          </button>
        </div>

        <CardContent className="p-4 space-y-3">
          {/* Seller name */}
          <div className="font-medium text-foreground">{farmerName || farmerId}</div>

          {/* Location */}
          {location && (
            <div className="flex items-center gap-1.5 text-sm text-muted-foreground">
              <MapPin className="w-3.5 h-3.5 shrink-0" />
              <span>{location}</span>
            </div>
          )}

          {/* Rating placeholder (no reviews data yet) */}
          <div className="flex items-center gap-1.5 text-sm text-muted-foreground">
            <Star className="w-4 h-4 text-amber-500 fill-amber-500" />
            <span>—</span>
          </div>

          {/* GST */}
          {hasGst && (
            <div className="flex items-center gap-1.5 text-sm text-muted-foreground">
              <CheckCircle className="w-4 h-4 text-green-600" />
              <span>GST</span>
            </div>
          )}

          {/* Product features (compact) */}
          {showFeatures && (
            <div className="space-y-1 text-xs text-muted-foreground">
              {hasSpecs && (
                <div className="flex flex-col gap-0.5">
                  {grade && <span className="capitalize">Grade: {grade.replace(/-/g, " ")}</span>}
                  {moistureContent != null && <span>Moisture: {moistureContent}%</span>}
                  {purity != null && <span>Purity: {purity}%</span>}
                  {origin && <span>Origin: {origin}</span>}
                </div>
              )}
              {hasFeatures && (
                <div className="flex flex-col gap-0.5">
                  {visibleFeatures.slice(0, 3).map((f, idx) => (
                    <span key={idx}>{formatFeature(f)}</span>
                  ))}
                  {visibleFeatures.length > 3 && <span>+{visibleFeatures.length - 3} more</span>}
                </div>
              )}
            </div>
          )}

          {/* Actions - cart only for buyers */}
          <div className="pt-2 flex gap-2">
            <Button
              variant="outline"
              size="sm"
              className="flex-1 gap-1"
              disabled={addingToCart}
              onClick={async () => {
                if (!user) {
                  toast.error("Please sign in to add to cart.");
                  navigate("/login", { state: { from: `/product/${id}` } });
                  return;
                }
                if (!isPrime) {
                  toast.error("Prime membership required. Pay Prime to add this farmer's products to cart.");
                  navigate(`/product/${id}`, { state: { openPrime: true, autoAddAfterPrime: true } });
                  return;
                }
                setAddingToCart(true);
                const { error } = await addToCart(id, 1, {
                  id,
                  name,
                  price,
                  image_url: image,
                  farmer_id: farmerUuid ?? "",
                });
                setAddingToCart(false);
                if (!error) toast.success("Added to cart");
              }}
            >
              <ShoppingCart className="w-4 h-4" />
              Add to Cart
            </Button>
            <Button
              variant="default"
              size="sm"
              className="flex-1 bg-teal-600 hover:bg-teal-700 text-white"
              onClick={() => navigate(`/product/${id}/enquiry`)}
            >
              Enquiry
            </Button>
          </div>

          {!isPrime && (
            <p className="text-xs text-muted-foreground/80 flex items-center gap-1">
              <Lock className="w-3 h-3" />
              Become Prime for full details & contact
            </p>
          )}
        </CardContent>
      </Card>
    </>
  );
};

export default ProductCard;
