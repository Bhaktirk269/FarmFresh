import { Link, useLocation, useNavigate, useSearchParams } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Sprout, Menu, X, Search, ShoppingCart, MapPin, Loader2, LogOut } from "lucide-react";
import { useState, useEffect } from "react";
import { toast } from "sonner";
import { useAuth } from "@/hooks/useAuth";
import { useIsFarmer } from "@/hooks/useIsFarmer";
import { useFarmerRegisteredName } from "@/hooks/useFarmerRegisteredName";
import { useCart } from "@/contexts/CartContext";
import ProfileDropdown from "@/components/ProfileDropdown";
import { LOCATION_OPTIONS } from "@/data/indianLocations";
import cerealsImage from "@/assets/cereals.jpg";

const STORAGE_KEY = "farmfresh_selected_city";
const DELIVERY_LOCATION_KEY = "farmfresh_delivery_location";

const Navbar = () => {
  const location = useLocation();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const { user, loading: authLoading, signOut } = useAuth();
  const { isFarmer, loading: farmerRoleLoading } = useIsFarmer();
  const { fullName: farmerRegisteredName, loading: farmerRegisteredNameLoading } = useFarmerRegisteredName(
    user?.id,
    isFarmer,
    farmerRoleLoading
  );
  const { cartCount, items: cartItems, loading: cartLoading } = useCart();
  const showCart = true;
  const [isMenuOpen, setIsMenuOpen] = useState(false);
  const [locationValue, setLocationValue] = useState("");
  const [deliveryLabel, setDeliveryLabel] = useState("Select delivery location");
  const [searchInput, setSearchInput] = useState("");

  useEffect(() => {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (saved) setLocationValue(saved);
    const delivery = localStorage.getItem(DELIVERY_LOCATION_KEY);
    if (delivery) setDeliveryLabel(delivery);
  }, []);

  // When on products page, keep Navbar search box in sync with URL ?q=
  useEffect(() => {
    if (location.pathname === "/products") {
      const q = searchParams.get("q") ?? "";
      setSearchInput(q);
    }
  }, [location.pathname, searchParams]);

  const handleCityChange = (value: string) => {
    const isNone = value === " " || value === "__all__";
    setLocationValue(isNone ? "" : value);
    if (!isNone && value) {
      localStorage.setItem(STORAGE_KEY, value);
      localStorage.setItem(DELIVERY_LOCATION_KEY, value);
      setDeliveryLabel(value);
    } else {
      localStorage.removeItem(STORAGE_KEY);
      localStorage.removeItem(DELIVERY_LOCATION_KEY);
      setDeliveryLabel("Select delivery location");
    }
  };

  const handleSearch = (e: React.FormEvent) => {
    e.preventDefault();
    const q = searchInput.trim();
    const params = new URLSearchParams();
    if (q) params.set("q", q);
    if (locationValue && locationValue !== "__all__") params.set("city", locationValue);
    navigate(params.toString() ? `/products?${params.toString()}` : "/products");
  };

  const sellerNavPath = user && !authLoading && !farmerRoleLoading && isFarmer ? "/farmer-dashboard" : "/sell";
  const sellerNavLabel =
    user && !authLoading && !farmerRoleLoading && isFarmer ? "Farmer Dashboard" : "Sell";

  // Sellers: never use the email local-part; while role/name resolve, use a neutral placeholder (same for buyers during role check).
  const profileMenuDisplayName = !user
    ? "User"
    : farmerRoleLoading
      ? "…"
      : isFarmer
        ? farmerRegisteredNameLoading
          ? "…"
          : farmerRegisteredName || "Seller"
        : user.email?.split("@")[0] || "User";

  const profileLabelLoading = !!user && (farmerRoleLoading || (isFarmer && farmerRegisteredNameLoading));

  const signInHref = /^\/(sell|farmer-register|farmer-dashboard|farmer-sign-in)(\/|$)/.test(location.pathname)
    ? "/farmer-sign-in"
    : "/login";

  /** Seller accounts use the dashboard seller bar for identity; hide the global profile/greeting menu. */
  const hideGlobalProfileMenu = !!user && !farmerRoleLoading && isFarmer;

  const handleSellerSignOut = async () => {
    await signOut();
    toast.success("Logged out successfully");
    navigate("/");
  };

  const navLinks: {
    path: string;
    label: string;
    isActive: (pathname: string) => boolean;
  }[] = [
    { path: "/", label: "Home", isActive: (p) => p === "/" },
    { path: "/farmers-near-me", label: "Find farmers near you", isActive: (p) => p === "/farmers-near-me" },
    {
      path: sellerNavPath,
      label: sellerNavLabel,
      isActive: (p) => p === sellerNavPath || (sellerNavPath === "/farmer-dashboard" && p === "/sell"),
    },
    {
      path: "/consumer-dashboard",
      label: "Buyer Dashboard",
      isActive: (p) => p === "/consumer-dashboard" || p.startsWith("/consumer-dashboard/"),
    },
    {
      path: "/#help",
      label: "Help",
      isActive: (p) => p === "/" && location.hash === "#help",
    },
  ];

  return (
    <nav className="fixed top-0 left-0 right-0 z-50 bg-background/80 backdrop-blur-md border-b border-border">
      <div className="container mx-auto px-4">
        <div className="flex items-center justify-between h-16">
          <Link to="/" className="flex items-center gap-2 shrink-0">
            <div className="w-10 h-10 rounded-full bg-gradient-hero flex items-center justify-center">
              <Sprout className="w-5 h-5 text-primary-foreground" />
            </div>
            <span className="font-serif text-xl font-bold text-foreground">FarmFresh</span>
          </Link>

          {/* Desktop: Deliver to (Amazon-style) + Location + Search */}
          <div className="hidden md:flex flex-1 items-center gap-3 max-w-2xl mx-4">
            <div className="flex items-center gap-1 text-sm text-muted-foreground shrink-0">
              <MapPin className="w-4 h-4" />
              <span className="hidden lg:inline">Deliver to</span>
            </div>
            <Select value={locationValue || "__all__"} onValueChange={handleCityChange}>
              <SelectTrigger className="w-[140px] h-10 border-border bg-muted/50">
                <SelectValue placeholder={deliveryLabel} />
              </SelectTrigger>
              <SelectContent>
                {LOCATION_OPTIONS.map((city) => (
                  <SelectItem key={city.value || "all"} value={city.value || " "}>{city.label}</SelectItem>
                ))}
              </SelectContent>
            </Select>
            <form onSubmit={handleSearch} className="flex flex-1 min-w-0">
              <Input
                type="text"
                placeholder="Enter product / service to search"
                value={searchInput}
                onChange={(e) => setSearchInput(e.target.value)}
                className="h-10 rounded-r-none border-r-0"
              />
              <Button type="submit" variant="default" size="default" className="h-10 rounded-l-none px-4 bg-primary hover:bg-primary/90">
                <Search className="w-4 h-4" />
              </Button>
            </form>
            <Link to="/products">
              <Button variant="secondary" size="sm" className="h-10 whitespace-nowrap">Get Best Price</Button>
            </Link>
          </div>

          {/* Desktop Navigation */}
          <div className="hidden md:flex items-center gap-6">
            {navLinks.map((link) => {
              const active = link.isActive(location.pathname);
              return (
              <Link
                key={`${link.path}-${link.label}`}
                to={link.path}
                className={`text-sm font-medium transition-colors hover:text-primary ${
                  active ? "text-primary" : "text-muted-foreground"
                }`}
              >
                {link.label}
              </Link>
            );
            })}
          </div>

          <div className="hidden md:flex items-center gap-3">
            {showCart && (
            <Popover>
              <PopoverTrigger asChild>
                <button type="button" className="relative p-2 rounded-full hover:bg-muted transition-colors">
                  <ShoppingCart className="w-5 h-5 text-foreground" />
                  {cartCount > 0 && (
                    <span className="absolute -top-0.5 -right-0.5 h-4 min-w-4 px-1 flex items-center justify-center rounded-full bg-primary text-primary-foreground text-xs font-medium">
                      {cartCount > 99 ? "99+" : cartCount}
                    </span>
                  )}
                </button>
              </PopoverTrigger>
              <PopoverContent className="w-96 p-0" align="end">
                <div className="p-3 border-b border-border">
                  <div className="flex flex-col gap-1">
                    <h3 className="font-semibold text-foreground">
                      {cartItems.length === 0 ? "Your Cart" : `${cartItems.length} item${cartItems.length !== 1 ? "s" : ""} in cart`}
                    </h3>
                    {cartItems.length > 0 && (
                      <p className="text-sm font-semibold text-primary">
                        Subtotal: ₹{cartItems.reduce((sum, i) => sum + (i.product ? Number(i.product.price) * i.quantity : 0), 0).toFixed(2)}
                      </p>
                    )}
                  </div>
                </div>
                <div className="max-h-80 overflow-y-auto" aria-label="Cart items list">
                  {cartLoading ? (
                    <div className="p-6 flex justify-center">
                      <Loader2 className="w-6 h-6 animate-spin text-muted-foreground" />
                    </div>
                  ) : cartItems.length === 0 ? (
                    <div className="p-6 text-center text-sm text-muted-foreground">
                      <ShoppingCart className="w-10 h-10 mx-auto mb-2 opacity-50" />
                      <p>Your cart is empty</p>
                      <Button asChild variant="outline" size="sm" className="mt-3">
                        <Link to="/products">Shop products</Link>
                      </Button>
                    </div>
                  ) : (
                    <ul className="divide-y divide-border">
                      {cartItems.map((item) => (
                        <li key={item.product_id} className="p-3 flex gap-3 hover:bg-muted/50 transition-colors">
                          <div className="w-14 h-14 rounded-md overflow-hidden bg-muted shrink-0">
                            <img
                              src={item.product?.image_url || cerealsImage}
                              alt={item.product?.name || "Product"}
                              className="w-full h-full object-cover"
                            />
                          </div>
                          <div className="min-w-0 flex-1">
                            <Link to={`/product/${item.product_id}`} className="text-sm font-medium text-foreground hover:text-primary line-clamp-2">
                              {item.custom_name?.trim() || item.product?.name || "Product"}
                            </Link>
                            <p className="text-xs text-muted-foreground mt-0.5">
                              Qty: {item.quantity} · ₹{item.product ? Number(item.product.price).toFixed(2) : "0"}/kg
                            </p>
                          </div>
                          <p className="text-sm font-semibold shrink-0">
                            ₹{item.product ? (Number(item.product.price) * item.quantity).toFixed(2) : "0"}
                          </p>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
                {!cartLoading && cartItems.length > 0 && (
                  <div className="p-3 border-t border-border space-y-2 bg-muted/30">
                    <Button asChild className="w-full bg-primary hover:bg-primary/90" size="sm">
                      <Link to="/checkout">Proceed to Checkout</Link>
                    </Button>
                    <Button asChild variant="outline" className="w-full" size="sm">
                      <Link to="/cart">View cart</Link>
                    </Button>
                  </div>
                )}
              </PopoverContent>
            </Popover>
            )}
            {!user ? (
              <>
                <Link to={signInHref}>
                  <Button variant="ghost" size="sm">Sign In</Button>
                </Link>
                <Link to="/consumer-register">
                  <Button variant="hero" size="sm">Get Started</Button>
                </Link>
              </>
            ) : hideGlobalProfileMenu ? (
              <Button type="button" variant="ghost" size="sm" className="gap-2 text-muted-foreground" onClick={() => void handleSellerSignOut()}>
                <LogOut className="w-4 h-4" />
                Sign out
              </Button>
            ) : (
              <ProfileDropdown
                userName={profileMenuDisplayName}
                userEmail={user.email ?? null}
                userPhone={user.phone || null}
                isVerified={!!user.phone}
                isFarmer={!farmerRoleLoading && isFarmer}
                profileLabelLoading={profileLabelLoading}
              />
            )}
          </div>

          {/* Mobile Menu Button */}
          <button
            className="md:hidden p-2"
            onClick={() => setIsMenuOpen(!isMenuOpen)}
          >
            {isMenuOpen ? <X className="w-6 h-6" /> : <Menu className="w-6 h-6" />}
          </button>
        </div>

        {/* Mobile Navigation */}
        {isMenuOpen && (
          <div className="md:hidden py-4 border-t border-border animate-fade-up">
            <form onSubmit={handleSearch} className="flex gap-2 px-4 pb-3">
              <Input
                type="text"
                placeholder="Enter product or crop"
                value={searchInput}
                onChange={(e) => setSearchInput(e.target.value)}
                className="flex-1"
              />
              <Button type="submit" size="sm">Search</Button>
            </form>
            {showCart && (
            <Link to="/cart" className="flex items-center gap-2 px-4 py-2 text-sm font-medium" onClick={() => setIsMenuOpen(false)}>
              <ShoppingCart className="w-5 h-5" />
              Cart {cartCount > 0 && `(${cartCount})`}
            </Link>
            )}
            <div className="flex flex-col gap-3">
              {navLinks.map((link) => {
                const mActive = link.isActive(location.pathname);
                return (
                <Link
                  key={`${link.path}-${link.label}`}
                  to={link.path}
                  onClick={() => setIsMenuOpen(false)}
                  className={`px-4 py-2 text-sm font-medium rounded-lg transition-colors ${
                    mActive
                      ? "bg-primary/10 text-primary"
                      : "text-muted-foreground hover:bg-muted"
                  }`}
                >
                  {link.label}
                </Link>
              );
              })}
              <div className="flex gap-2 px-4 pt-2">
                {!user ? (
                  <>
                    <Link to={signInHref} className="flex-1">
                      <Button variant="outline" size="sm" className="w-full">Sign In</Button>
                    </Link>
                    <Link to="/consumer-register" className="flex-1">
                      <Button variant="hero" size="sm" className="w-full">Get Started</Button>
                    </Link>
                  </>
                ) : hideGlobalProfileMenu ? (
                  <Button type="button" variant="outline" size="sm" className="w-full gap-2" onClick={() => void handleSellerSignOut()}>
                    <LogOut className="w-4 h-4" />
                    Sign out
                  </Button>
                ) : (
                  <ProfileDropdown
                    userName={profileMenuDisplayName}
                    userEmail={user.email ?? null}
                    userPhone={user.phone || null}
                    isVerified={!!user.phone}
                    isFarmer={!farmerRoleLoading && isFarmer}
                    profileLabelLoading={profileLabelLoading}
                  />
                )}
              </div>
            </div>
          </div>
        )}
      </div>
    </nav>
  );
};

export default Navbar;
