import { useState, useEffect, useMemo, useCallback } from "react";
import { useSearchParams, Link } from "react-router-dom";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Search, Filter, SlidersHorizontal, Loader2, Paperclip } from "lucide-react";
import Navbar from "@/components/Navbar";
import Footer from "@/components/Footer";
import ProductCard from "@/components/ProductCard";
import { supabase, SUPABASE_CONFIG_OK } from "@/integrations/supabase/client";
import { toast } from "sonner";
import { useAuth } from "@/hooks/useAuth";
import noProductImage from "@/assets/no-product-image.svg";
import { getListingImageUrl, normalizeProductFeatures } from "@/lib/productListingImage";
import {
  getInterestedInOptionsForSearch,
  PROCESSING_TYPE_OPTIONS,
  BROKEN_RATIO_OPTIONS,
  CLEANING_PROCESS_OPTIONS,
  QUANTITY_UNITS,
} from "@/data/productSpecsOptions";
import { INDIAN_CITIES } from "@/data/indianLocations";

interface Product {
  id: string;
  name: string;
  price: number;
  image: string;
  category: string;
  farmerId: string;
  farmerUuid: string;
  farmerName: string;
  location: string;
  sellerCity?: string | null;
  sellerState?: string | null;
  hasGst: boolean;
  expiresIn: string;
  negotiable: boolean;
  features: string[];
  grade?: string | null;
  moistureContent?: number | null;
  purity?: number | null;
  origin?: string | null;
  harvestDate?: string | null;
  description?: string | null;
}

const getCategoryImage = (_category: string) => noProductImage;

/** Cereal types shown in filter (all under cereals). */
const CEREAL_FILTER_OPTIONS = [
  { value: "rice", label: "Rice" },
  { value: "wheat", label: "Wheat" },
  { value: "maize", label: "Maize" },
  { value: "jowar", label: "Jowar" },
  { value: "ragi", label: "Ragi" },
] as const;

function getCerealCategoryLabel(value: string): string {
  if (value === "all") return "All Products";
  return CEREAL_FILTER_OPTIONS.find((o) => o.value === value)?.label ?? value;
}

/** When category is "cereals", use productType from features (wheat, rice, maize, jowar, ragi, other) so buyers see "Wheat" etc. */
function getDisplayCategory(category: string, features: string[] | null | undefined): string {
  if (category !== "cereals" || !features?.length) return category;
  const productType = features.find((f) => f.toLowerCase().startsWith("producttype:"));
  if (!productType) return category;
  const value = productType.split(":")[1]?.trim().toLowerCase();
  if (["wheat", "rice", "maize", "jowar", "ragi", "other"].includes(value)) return value;
  return category;
}

/** Check if product features match a spec key-value (e.g. spec:processingType=steam) */
function productHasSpec(product: Product, key: string, value: string): boolean {
  if (!product.features?.length) return false;
  const low = value.toLowerCase();
  return product.features.some((f) => {
    if (!f.startsWith("spec:") || !f.includes("=")) return false;
    const rest = f.slice(5);
    const eq = rest.indexOf("=");
    const k = rest.slice(0, eq).toLowerCase();
    const v = rest.slice(eq + 1).toLowerCase();
    return k === key.toLowerCase() && (v === low || v.includes(low));
  });
}

/** Check if product features or name/category contain the given text */
function productMatchesInterestedIn(product: Product, option: string): boolean {
  const low = option.toLowerCase();
  if (product.name.toLowerCase().includes(low)) return true;
  if (product.category?.toLowerCase().includes(low)) return true;
  if (product.features?.some((f) => f.toLowerCase().includes(low))) return true;
  if (product.description?.toLowerCase().includes(low)) return true;
  return false;
}

/** Match product location to selected city (handles Athani/Athni) */
function productMatchesCity(product: Product, cityFilter: string): boolean {
  if (!cityFilter.trim()) return true;
  const cityLow = cityFilter.trim().toLowerCase();
  const loc = (product.location || "").toLowerCase();
  const sellerCityLow = (product.sellerCity || "").toLowerCase();
  if (cityLow === "athani" || cityLow === "athni") {
    return loc.includes("athani") || loc.includes("athni") || sellerCityLow === "athani" || sellerCityLow === "athni";
  }
  return loc.includes(cityLow) || sellerCityLow === cityLow;
}


const Products = () => {
  const { user } = useAuth();
  const [searchParams, setSearchParams] = useSearchParams();
  const qFromUrl = searchParams.get("q") ?? "";
  const cityFromUrl = searchParams.get("city") ?? "";
  const farmerFromUrl = searchParams.get("farmer") ?? "";
  const [searchQuery, setSearchQuery] = useState(qFromUrl);
  const [selectedCategory, setSelectedCategory] = useState("all");
  const [sortBy, setSortBy] = useState("newest");
  const [products, setProducts] = useState<Product[]>([]);
  const [loading, setLoading] = useState(true);
  const [fetchError, setFetchError] = useState<string | null>(null);
  // Location filter (always visible in main bar)
  const [sellerCity, setSellerCity] = useState("");
  // Buyer filters (shown when search is active)
  const [quantity, setQuantity] = useState("");
  const [quantityUnit, setQuantityUnit] = useState("kg");
  const [interestedIn, setInterestedIn] = useState<string[]>([]);
  const [cleaningProcess, setCleaningProcess] = useState<string | null>(null);
  const [processingType, setProcessingType] = useState<string | null>(null);
  const [brokenRatio, setBrokenRatio] = useState<string | null>(null);
  const [sellerType, setSellerType] = useState<"local" | "all">("all");
  const [additionalDetails, setAdditionalDetails] = useState("");
  const [showAllInterestedIn, setShowAllInterestedIn] = useState(false);
  const [showAllBrokenRatio, setShowAllBrokenRatio] = useState(false);
  /** product_id → product_favorites.id */
  const [favRowByProductId, setFavRowByProductId] = useState<Record<string, string>>({});

  const loadFavoriteRows = useCallback(async () => {
    if (!user?.id) {
      setFavRowByProductId({});
      return;
    }
    const { data, error } = await supabase
      .from("product_favorites")
      .select("id, product_id")
      .eq("user_id", user.id);
    if (error) {
      if (import.meta.env.DEV) console.warn("product_favorites (products page):", error);
      return;
    }
    const m: Record<string, string> = {};
    for (const row of data ?? []) {
      m[row.product_id] = row.id;
    }
    setFavRowByProductId(m);
  }, [user?.id]);

  useEffect(() => {
    void loadFavoriteRows();
  }, [loadFavoriteRows]);

  const handleFavoriteRowChange = useCallback((productId: string, rowId: string | null) => {
    setFavRowByProductId((prev) => {
      const next = { ...prev };
      if (rowId) next[productId] = rowId;
      else delete next[productId];
      return next;
    });
  }, []);

  useEffect(() => {
    setSearchQuery(qFromUrl);
  }, [qFromUrl]);

  // Keep URL in sync when user types in search so Navbar and refresh show the same search
  const updateSearchQuery = (value: string) => {
    setSearchQuery(value);
    const next = new URLSearchParams(searchParams);
    const q = value.trim();
    if (q) next.set("q", q);
    else next.delete("q");
    setSearchParams(next, { replace: true });
  };

  useEffect(() => {
    if (cityFromUrl) setSellerCity(cityFromUrl);
  }, [cityFromUrl]);

  useEffect(() => {
    fetchProducts();
  }, []);

  // Real-time: refetch products when table changes (new listings, updates, removals)
  useEffect(() => {
    const channel = supabase
      .channel("products-list")
      .on("postgres_changes", { event: "*", schema: "public", table: "products" }, () => {
        fetchProducts();
      })
      .subscribe();
    return () => {
      supabase.removeChannel(channel);
    };
  }, []);

  const fetchProducts = async (retryingAfterRefresh = false) => {
    setLoading(true);
    setFetchError(null);
    const { data, error } = await supabase
      .from('products')
      .select(`
        id,
        name,
        price,
        category,
        is_negotiable,
        expires_at,
        image_url,
        description,
        features,
        grade,
        moisture_content,
        purity,
        origin,
        harvest_date,
        farmer_id,
        farmers (
          id,
          farmer_display_id,
          full_name,
          address,
          city,
          state,
          gst_number
        )
      `)
      .or('is_active.eq.true,is_active.is.null')
      .order('created_at', { ascending: false });

    if (error) {
      const msg = error?.message || String(error);
      const isJwtExpired = /expired|jwt/i.test(msg);

      // If session JWT expired, refresh session and retry once
      if (isJwtExpired && !retryingAfterRefresh) {
        const { error: refreshError } = await supabase.auth.refreshSession();
        if (!refreshError) {
          setLoading(false);
          return fetchProducts(true);
        }
      }

      console.error('Error fetching products:', error);
      setFetchError(msg);
      if (!SUPABASE_CONFIG_OK) {
        toast.error('Supabase not configured. Add VITE_SUPABASE_URL and VITE_SUPABASE_PUBLISHABLE_KEY to .env');
      } else {
        toast.error(`Could not load products. ${msg}`);
      }
      setProducts([]);
      setLoading(false);
      return;
    }
    setFetchError(null);

    const formattedProducts: Product[] = (data || []).map((product: {
      id: string;
      name: string;
      price: number;
      category: string;
      is_negotiable: boolean;
      expires_at: string;
      image_url: string | null;
      description: string | null;
      features: string[] | null;
      grade: string | null;
      moisture_content: number | null;
      purity: number | null;
      origin: string | null;
      harvest_date: string | null;
      farmer_id: string;
      farmers: {
        id: string;
        farmer_display_id: string;
        full_name: string;
        address: string;
        city: string | null;
        state: string | null;
        gst_number: string | null;
      } | null;
    }) => {
      const expiresAt = new Date(product.expires_at);
      const now = new Date();
      const daysLeft = Math.ceil((expiresAt.getTime() - now.getTime()) / (1000 * 60 * 60 * 24));
      const f = product.farmers;
      const locationParts = [f?.city, f?.state].filter(Boolean);
      const locationStr = locationParts.length > 0 ? locationParts.join(", ") : (f?.address?.split(',').pop()?.trim() || "India");

      const feat = normalizeProductFeatures(product.features);
      const displayCategory = getDisplayCategory(product.category, feat);
      return {
        id: product.id,
        name: product.name,
        price: product.price,
        image: getListingImageUrl(product.image_url, feat, getCategoryImage(displayCategory)),
        category: displayCategory,
        farmerId: f?.farmer_display_id || 'N/A',
        farmerUuid: f?.id || product.farmer_id || '',
        farmerName: f?.full_name || 'Unknown',
        location: locationStr,
        sellerCity: f?.city ?? null,
        sellerState: f?.state ?? null,
        hasGst: !!(f?.gst_number?.trim()),
        expiresIn: daysLeft > 0 ? `${daysLeft} days` : 'Expired',
        negotiable: product.is_negotiable,
        description: product.description ?? null,
        features: feat,
        grade: product.grade ?? null,
        moistureContent: product.moisture_content ?? null,
        purity: product.purity ?? null,
        origin: product.origin ?? null,
        harvestDate: product.harvest_date ?? null,
      };
    });

    setProducts(formattedProducts);
    setLoading(false);
  };

  // Cereal types only (Rice, Wheat, Maize, Jowar, Ragi — all under cereals)
  const categoriesFromDb = CEREAL_FILTER_OPTIONS.map((o) => o.value);

  const getProductDisplayCategory = (p: Product) => (getDisplayCategory(p.category, p.features) ?? "").toLowerCase();
  const matchesCategoryFilter = (p: Product) => {
    if (selectedCategory === "all") return true; // show all products when "All Categories" is selected
    const displayCat = getProductDisplayCategory(p);
    const rawCat = (p.category ?? "").toLowerCase();
    return displayCat === selectedCategory || rawCat === selectedCategory;
  };

  const q = searchQuery.trim().toLowerCase();
  const searchAndCategoryFiltered = products.filter(product => {
    if (!q) return matchesCategoryFilter(product);
    const matchesSearch =
      product.name.toLowerCase().includes(q) ||
      product.farmerId.toLowerCase().includes(q) ||
      (product.category && product.category.toLowerCase().includes(q)) ||
      (product.description && product.description.toLowerCase().includes(q)) ||
      (product.grade && product.grade.toLowerCase().includes(q)) ||
      (product.origin && product.origin.toLowerCase().includes(q)) ||
      (product.features && product.features.some((f) => f.toLowerCase().includes(q)));
    return matchesSearch && matchesCategoryFilter(product);
  });

  const showBuyerFilters = q.length > 0;

  // Apply location (city) and farmer-from-URL filter always so products match selected location
  const filteredByLocationAndFarmer = searchAndCategoryFiltered.filter((product) => {
    if (farmerFromUrl && product.farmerUuid !== farmerFromUrl) return false;
    if (sellerCity.trim() && !productMatchesCity(product, sellerCity)) return false;
    return true;
  });

  // "I am interested in" = same options as seller product block (by search term)
  const interestedInOptions = useMemo(
    () => (q ? getInterestedInOptionsForSearch(searchQuery.trim()) : []),
    [searchQuery, q]
  );

  const filteredByBuyerFilters = showBuyerFilters ? filteredByLocationAndFarmer.filter((product) => {
    if (interestedIn.length > 0 && !interestedIn.some((opt) => productMatchesInterestedIn(product, opt))) return false; // match any selected
    if (cleaningProcess) {
      const hasSortex = product.features?.some((f) => f.toLowerCase().includes("sortex") && !f.toLowerCase().includes("non-sortex"));
      const hasNonSortex = product.features?.some((f) => f.toLowerCase().includes("non-sortex"));
      if (cleaningProcess === "sortex" && !hasSortex) return false;
      if (cleaningProcess === "non-sortex" && !hasNonSortex && hasSortex) return false;
    }
    if (processingType && !productHasSpec(product, "processingType", processingType)) return false;
    if (brokenRatio) {
      const label = brokenRatio.toLowerCase();
      const possibleValues = [
        label.replace(/\s+/g, "-").replace("%", ""),
        label.replace(/\s+to\s+/, "-to-").replace("%", "").replace("up-to-", "up-to-"),
        brokenRatio.replace("%", "").trim(),
        ...(label.includes("nil") ? ["nil"] : []),
        ...(label.includes("100") ? ["100", "100-broken"] : []),
        ...(/\d+/.test(brokenRatio) ? [brokenRatio.replace(/%/g, "").trim()] : []),
      ].filter(Boolean);
      const match = product.features?.some((f) => {
        const fl = f.toLowerCase();
        if (!fl.includes("broken") && !fl.includes("brokenpercentage")) return false;
        return possibleValues.some((v) => fl.includes(v));
      });
      if (!match) return false;
    }
    if (sellerCity.trim() && sellerType === "local" && !productMatchesCity(product, sellerCity)) return false;
    return true;
  }) : filteredByLocationAndFarmer;

  const sortedProducts = [...filteredByBuyerFilters].sort((a, b) => {
    switch (sortBy) {
      case "price-low":
        return a.price - b.price;
      case "price-high":
        return b.price - a.price;
      case "newest":
      default:
        return 0;
    }
  });

  return (
    <div className="min-h-screen bg-background">
      <Navbar />

      <div className="pt-24 pb-20">
        <div className="container mx-auto px-4">
          {/* Header */}
          <div className="text-center mb-10">
            <h1 className="font-serif text-4xl font-bold text-foreground mb-4">
              Fresh Farm Products
            </h1>
            <p className="text-muted-foreground max-w-2xl mx-auto">
              Browse products directly from verified farmers across India
            </p>
          </div>

          {/* Filters */}
          <div className="flex flex-col md:flex-row gap-4 mb-8">
            <div className="relative flex-1">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-5 h-5 text-muted-foreground" />
              <Input
                placeholder="Search products or farmer ID..."
                value={searchQuery}
                onChange={(e) => updateSearchQuery(e.target.value)}
                className="pl-10"
              />
            </div>
            <div className="flex flex-wrap gap-3">
              <Select value={sellerCity || " "} onValueChange={(v) => setSellerCity(v === " " ? "" : v)}>
                <SelectTrigger className="w-[160px]">
                  <SelectValue placeholder="Location (city)" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value=" ">All locations</SelectItem>
                  {INDIAN_CITIES.map((c) => (
                    <SelectItem key={c.value} value={c.label}>{c.label}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <Select value={selectedCategory} onValueChange={setSelectedCategory}>
                <SelectTrigger className="w-[160px]">
                  <Filter className="w-4 h-4 mr-2" />
                  <SelectValue placeholder="Category" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All Categories</SelectItem>
                  {categoriesFromDb.map((cat) => (
                    <SelectItem key={cat} value={cat}>{getCerealCategoryLabel(cat)}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <Select value={sortBy} onValueChange={setSortBy}>
                <SelectTrigger className="w-[160px]">
                  <SlidersHorizontal className="w-4 h-4 mr-2" />
                  <SelectValue placeholder="Sort by" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="newest">Newest First</SelectItem>
                  <SelectItem value="price-low">Price: Low to High</SelectItem>
                  <SelectItem value="price-high">Price: High to Low</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>

          {/* Results Count */}
          <p className="text-muted-foreground mb-6">
            Showing {sortedProducts.length} products
          </p>

          <div className={showBuyerFilters ? "flex flex-col lg:flex-row gap-8" : ""}>
            {/* Buyer filter sidebar - shown when search is active (e.g. "rice") */}
            {showBuyerFilters && (
              <aside className="w-full lg:w-80 shrink-0 rounded-xl border border-border bg-card p-6 shadow-sm space-y-6">
                <h2 className="text-xl font-bold text-foreground capitalize border-b border-border pb-2">{searchQuery.trim() || "Filters"}</h2>

                <div className="space-y-2">
                  <label className="text-sm font-medium text-foreground block">Quantity</label>
                  <div className="flex gap-2 items-center">
                    <Input
                      type="number"
                      min={0}
                      placeholder="0"
                      value={quantity}
                      onChange={(e) => setQuantity(e.target.value.replace(/\D/g, "").slice(0, 8))}
                      className="w-20 h-10"
                    />
                    <div className="flex rounded-full border border-input overflow-hidden bg-muted/30">
                      {QUANTITY_UNITS.map((u) => (
                        <button
                          key={u.value}
                          type="button"
                          onClick={() => setQuantityUnit(u.value)}
                          className={`px-4 py-2 text-sm font-medium transition-colors rounded-full ${quantityUnit === u.value ? "bg-primary text-primary-foreground shadow-sm" : "hover:bg-muted"}`}
                        >
                          {u.label}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>

                <div className="space-y-2">
                  <label className="text-sm font-medium text-foreground block">I am interested in</label>
                  <div className="flex flex-wrap gap-2">
                    {(showAllInterestedIn ? interestedInOptions : interestedInOptions.slice(0, 6)).map((opt) => {
                      const isSelected = interestedIn.includes(opt);
                      return (
                        <button
                          key={opt}
                          type="button"
                          onClick={() => setInterestedIn((prev) => (isSelected ? prev.filter((x) => x !== opt) : [...prev, opt]))}
                          className={`px-4 py-2 rounded-full text-sm font-medium border transition-colors ${isSelected ? "bg-primary text-primary-foreground border-primary" : "bg-muted/50 border-border hover:bg-muted"}`}
                        >
                          {opt}
                        </button>
                      );
                    })}
                  </div>
                  {interestedInOptions.length > 6 && (
                    <button type="button" onClick={() => setShowAllInterestedIn((v) => !v)} className="text-sm text-primary font-medium hover:underline">
                      {showAllInterestedIn ? "Show Less" : "Show More"}
                    </button>
                  )}
                </div>

                <div className="space-y-2">
                  <label className="text-sm font-medium text-foreground block">Cleaning Process</label>
                  <div className="flex flex-wrap gap-2">
                    {CLEANING_PROCESS_OPTIONS.map((opt) => (
                      <button
                        key={opt.value}
                        type="button"
                        onClick={() => setCleaningProcess((v) => (v === opt.value ? null : opt.value))}
                        className={`px-4 py-2 rounded-full text-sm font-medium border transition-colors ${cleaningProcess === opt.value ? "bg-primary text-primary-foreground border-primary" : "bg-muted/50 border-border hover:bg-muted"}`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="space-y-2">
                  <label className="text-sm font-medium text-foreground block">Processing Type</label>
                  <div className="flex flex-wrap gap-2">
                    {PROCESSING_TYPE_OPTIONS.map((opt) => (
                      <button
                        key={opt.value}
                        type="button"
                        onClick={() => setProcessingType((v) => (v === opt.value ? null : opt.value))}
                        className={`px-4 py-2 rounded-full text-sm font-medium border transition-colors ${processingType === opt.value ? "bg-primary text-primary-foreground border-primary" : "bg-muted/50 border-border hover:bg-muted"}`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="space-y-2">
                  <label className="text-sm font-medium text-foreground block">Broken Ratio</label>
                  <div className="flex flex-wrap gap-2">
                    {(showAllBrokenRatio ? BROKEN_RATIO_OPTIONS : BROKEN_RATIO_OPTIONS.slice(0, 4)).map((opt) => (
                      <button
                        key={opt}
                        type="button"
                        onClick={() => setBrokenRatio((v) => (v === opt ? null : opt))}
                        className={`px-4 py-2 rounded-full text-sm font-medium border transition-colors ${brokenRatio === opt ? "bg-primary text-primary-foreground border-primary" : "bg-muted/50 border-border hover:bg-muted"}`}
                      >
                        {opt}
                      </button>
                    ))}
                  </div>
                  <button type="button" onClick={() => setShowAllBrokenRatio((v) => !v)} className="text-sm text-primary font-medium hover:underline">
                    {showAllBrokenRatio ? "Show Less" : "Show More"}
                  </button>
                </div>

                <div className="space-y-2">
                  <label className="text-sm font-medium text-foreground block">Farmer City</label>
                  <Select value={sellerCity || " "} onValueChange={(v) => setSellerCity(v === " " ? "" : v)}>
                    <SelectTrigger className="w-full h-10">
                      <SelectValue placeholder="Select city" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value=" ">All cities</SelectItem>
                      {INDIAN_CITIES.map((c) => (
                        <SelectItem key={c.value} value={c.label}>{c.label}{c.state ? `, ${c.state}` : ""}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>

                <div className="space-y-2">
                  <label className="text-sm font-medium text-foreground block">Farmer Type</label>
                  <div className="flex flex-col gap-2">
                    <label className="flex items-center gap-2 cursor-pointer">
                      <input type="radio" name="sellerType" checked={sellerType === "local"} onChange={() => setSellerType("local")} className="rounded-full border-input" />
                      <span className="text-sm">Local Farmers Only</span>
                    </label>
                    <label className="flex items-center gap-2 cursor-pointer">
                      <input type="radio" name="sellerType" checked={sellerType === "all"} onChange={() => setSellerType("all")} className="rounded-full border-input" />
                      <span className="text-sm">All Farmers</span>
                    </label>
                  </div>
                </div>

                <div className="space-y-2">
                  <label className="text-sm font-medium text-foreground block">Additional Details</label>
                  <textarea
                    placeholder="Enter specific requirements or detail here..."
                    value={additionalDetails}
                    onChange={(e) => setAdditionalDetails(e.target.value)}
                    rows={3}
                    className="w-full rounded-lg border border-input bg-background px-3 py-2 text-sm ring-offset-background placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
                  />
                </div>

                <div className="flex flex-col gap-2 pt-2">
                  <Button type="button" variant="outline" size="sm" className="w-full gap-2 justify-center">
                    <Paperclip className="w-4 h-4" />
                    Attach File
                  </Button>
                  <Button
                    type="button"
                    className="w-full bg-primary hover:bg-primary/90"
                    onClick={() => document.getElementById("products-grid")?.scrollIntoView({ behavior: "smooth" })}
                  >
                    Search
                  </Button>
                </div>
              </aside>
            )}

            {/* Products Grid - main content */}
            <div id="products-grid" className={showBuyerFilters ? "flex-1 min-w-0" : ""}>
          {loading ? (
            <div className="flex items-center justify-center py-20">
              <Loader2 className="w-8 h-8 animate-spin text-primary" />
            </div>
          ) : sortedProducts.length > 0 ? (
            <>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-6">
                {sortedProducts.map((product, idx) => (
                  <div key={product.id} className="animate-fade-up" style={{ animationDelay: `${idx * 50}ms` }}>
                    <ProductCard
                      {...product}
                      favoriteRowId={favRowByProductId[product.id] ?? null}
                      onFavoriteRowChange={handleFavoriteRowChange}
                    />
                  </div>
                ))}
              </div>
              <div className="text-center mt-8">
                <Link
                  to="/products"
                  className="text-sm font-medium text-primary hover:underline"
                >
                  Click here to view more Sellers &gt;&gt;
                </Link>
              </div>
            </>
          ) : (
            <div className="text-center py-20">
              <p className="text-xl text-muted-foreground mb-4">No products found</p>
              <p className="text-sm text-muted-foreground mb-4">
                {fetchError
                  ? "Products could not be loaded. Check your connection and Supabase settings in .env, then try again."
                  : products.length === 0 && !loading
                    ? "No products are listed yet, or your filters may be hiding them. Try clearing filters or check back later."
                    : "Try clearing filters or a different search."}
              </p>
              <div className="flex flex-wrap gap-2">
                {fetchError && (
                  <Button onClick={() => fetchProducts()}>
                    Try again
                  </Button>
                )}
                <Button variant="outline" onClick={() => { updateSearchQuery(""); setSelectedCategory("all"); setSellerCity(""); setSearchParams(new URLSearchParams()); }}>
                  Clear Filters
                </Button>
              </div>
            </div>
          )}
            </div>
          </div>
        </div>
      </div>

      <Footer />
    </div>
  );
};

export default Products;
