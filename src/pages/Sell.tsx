import { useState, useMemo } from "react";
import { Link, useLocation, useNavigate, Navigate } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { CheckCircle2, FileText, Package, Building2, MapPin, Mail, User, Info, Phone, Loader2 } from "lucide-react";
import Navbar from "@/components/Navbar";
import Footer from "@/components/Footer";
import { toast } from "sonner";
import { useAuth } from "@/hooks/useAuth";
import { useIsFarmer } from "@/hooks/useIsFarmer";
import { INDIAN_STATES, INDIAN_CITIES, getCitiesByState } from "@/data/indianLocations";

const Sell = () => {
  const location = useLocation();
  const navigate = useNavigate();
  const { user, loading: authLoading, signOut } = useAuth();
  const { isFarmer, loading: farmerRoleLoading } = useIsFarmer();
  const forceNewFarmer = !!(location.state as { forceNewFarmer?: boolean } | null)?.forceNewFarmer;
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [formData, setFormData] = useState({
    yourName: "",
    companyName: "",
    pincode: "",
    city: "",
    state: "karnataka",
    email: "",
    phone: "",
  });

  const handleChange = (field: string, value: string) => {
    setFormData((prev) => {
      const next = { ...prev, [field]: value };
      if (field === "state") next.city = "";
      return next;
    });
  };

  const stateOptions = INDIAN_STATES;
  const cityOptions = useMemo(
    () => (formData.state ? getCitiesByState(formData.state) : INDIAN_CITIES),
    [formData.state]
  );

  const handleVerify = async (e: React.FormEvent) => {
    e.preventDefault();
    const { yourName, companyName, pincode, city, state, email, phone } = formData;
    if (!yourName?.trim()) {
      toast.error("Your Name is required");
      return;
    }
    if (!companyName?.trim()) {
      toast.error("Company/Business/Shop Name is required");
      return;
    }
    if (!pincode?.trim()) {
      toast.error("Pin Code is required");
      return;
    }
    if (!city?.trim()) {
      toast.error("City is required");
      return;
    }
    if (!state?.trim()) {
      toast.error("State is required");
      return;
    }
    if (!email?.trim()) {
      toast.error("Email ID is required");
      return;
    }
    if (!email.trim().includes("@")) {
      toast.error("Please enter a valid email address");
      return;
    }
    if (!phone?.trim()) {
      toast.error("Phone Number is required");
      return;
    }
    setIsSubmitting(true);
    toast.success("Business details saved. Proceeding to product details.");
    setIsSubmitting(false);
    const stateLabel = INDIAN_STATES.find((s) => s.value === state)?.label || state;
    navigate("/farmer-register", { state: { fromSell: true, businessDetails: { ...formData, state: stateLabel } } });
  };

  // Until auth finishes, do not show "Create account" — session restores from this browser via Supabase
  if (authLoading) {
    return (
      <div className="min-h-screen bg-background flex items-center justify-center">
        <Loader2 className="w-8 h-8 animate-spin text-primary" />
        <span className="sr-only">Checking your account…</span>
      </div>
    );
  }

  // While resolving farmer role for logged-in user, show loader (avoids flashing registration UI)
  if (user && farmerRoleLoading) {
    return (
      <div className="min-h-screen bg-background flex items-center justify-center">
        <Loader2 className="w-8 h-8 animate-spin text-primary" />
      </div>
    );
  }

  // Existing farmer: redirect immediately (no Sell / Create account UI flash)
  // Unless we explicitly want to create a NEW farmer account/profile.
  if (user && !authLoading && !farmerRoleLoading && isFarmer && !forceNewFarmer) {
    return <Navigate to="/farmer-dashboard" replace />;
  }

  return (
    <div className="min-h-screen bg-background">
      <Navbar />

      <div className="pt-24 pb-20 min-h-screen">
        {/* Full-width progress bar – only for users who are not yet registered farmers */}
        <div className="w-full border-b border-border bg-muted/20 py-4 mb-6">
          <div className="container mx-auto px-4">
            <p className="text-sm font-semibold text-foreground mb-3 text-center" id="registration-progress-label">
              Farmer registration progress
            </p>
            <div
              className="grid grid-cols-3 sm:flex sm:flex-nowrap sm:items-center sm:justify-between gap-4 sm:gap-2 max-w-3xl mx-auto"
              role="progressbar"
              aria-labelledby="registration-progress-label"
              aria-valuenow={2}
              aria-valuemin={1}
              aria-valuemax={3}
            >
              <div className="flex items-center gap-2 sm:flex-1 sm:min-w-0">
                <div className="w-8 h-8 rounded-full bg-green-600 flex items-center justify-center shrink-0">
                  <CheckCircle2 className="w-4 h-4 text-white" />
                </div>
                <span className="text-sm font-medium text-muted-foreground whitespace-nowrap">Account</span>
              </div>
              <div className="flex items-center gap-2 sm:flex-1 sm:min-w-0">
                <div className="w-8 h-8 rounded-full bg-primary flex items-center justify-center shrink-0">
                  <FileText className="w-4 h-4 text-primary-foreground" />
                </div>
                <span className="text-sm font-medium text-foreground whitespace-nowrap">Personal Details</span>
              </div>
              <div className="flex items-center gap-2 sm:flex-1 sm:min-w-0">
                <div className="w-8 h-8 rounded-full bg-muted flex items-center justify-center shrink-0">
                  <Package className="w-4 h-4 text-muted-foreground" />
                </div>
                <span className="text-sm font-medium text-muted-foreground whitespace-nowrap">Product Details</span>
              </div>
            </div>
          </div>
        </div>

        <div className="container mx-auto px-4 max-w-2xl">
          {/* Force-new-farmer mode: user is signed in as an existing farmer */}
          {user && isFarmer && forceNewFarmer && (
            <Card className="mb-6 border-primary/30 bg-primary/5">
              <CardContent className="pt-6">
                <div className="text-center py-4 space-y-4">
                  <FileText className="w-12 h-12 text-primary mx-auto" />
                  <div className="space-y-2">
                    <CardTitle className="text-lg">Create a new farmer profile</CardTitle>
                    <CardDescription>
                      You’re currently signed in with an account that already has a farmer profile. To add a new farmer’s
                      personal details and product details, you must create a new account (one farmer profile per account).
                    </CardDescription>
                  </div>
                  <div className="flex flex-col sm:flex-row gap-3 justify-center">
                    <Button
                      variant="outline"
                      onClick={() => navigate("/farmer-dashboard", { replace: true })}
                    >
                      Go to Farmer Dashboard
                    </Button>
                    <Button
                      onClick={async () => {
                        await signOut();
                        navigate("/farmer-register", {
                          replace: true,
                          state: { fromSell: true, publicFarmerSignup: true, forceNewFarmer: true },
                        });
                      }}
                    >
                      Create new account
                    </Button>
                  </div>
                </div>
              </CardContent>
            </Card>
          )}

          {/* Not logged in – prompt to sign in for farmer registration (one login per person) */}
          {!user && (
            <Card className="mb-6 border-primary/30 bg-primary/5">
              <CardContent className="pt-6">
                <div className="text-center py-4 space-y-4">
                  <FileText className="w-12 h-12 text-primary mx-auto" />
                  <div>
                    <CardTitle className="text-lg mb-2">Already a farmer?</CardTitle>
                    <CardDescription className="mb-4">
                      Sign in with the same phone or email you used when you registered. You will go straight to your farmer dashboard.
                    </CardDescription>
                    <Button asChild className="w-full sm:w-auto">
                      <Link to="/farmer-sign-in" state={{ from: "/sell" }}>Sign in to farmer dashboard</Link>
                    </Button>
                  </div>
                  <div className="border-t border-border pt-4">
                    <p className="text-sm text-muted-foreground mb-3">New to FarmFresh? Create one account (you can buy and sell with it).</p>
                    <Button variant="outline" asChild className="w-full sm:w-auto">
                      <Link to="/farmer-register" state={{ fromSell: true, publicFarmerSignup: true }}>
                        Create a new account
                      </Link>
                    </Button>
                  </div>
                </div>
              </CardContent>
            </Card>
          )}

          {/* Success banner (only when logged in and not already farmer) */}
          {user && !isFarmer && (
          <div className="rounded-lg bg-green-600/10 border border-green-600/20 text-green-800 dark:text-green-200 px-4 py-3 mb-6 text-center text-sm font-medium">
            Complete registration: add personal details, then product details to go to your farmer dashboard.
          </div>
          )}

          {/* Business Details form – only when logged in and not yet a registered farmer */}
          {user && !isFarmer && (
          <>
          {/* Title and form card */}
          <Card className="border-border shadow-sm">
            <CardHeader>
              <CardTitle className="font-serif text-2xl text-primary">
                Business Details
              </CardTitle>
              <CardDescription>
                Start adding your business details:
              </CardDescription>
            </CardHeader>
            <CardContent>
              <form onSubmit={handleVerify} className="space-y-4">
                <div className="space-y-2">
                  <Label htmlFor="yourName" className="text-foreground">
                    Your Name <span className="text-destructive">*</span>
                  </Label>
                  <div className="relative">
                    <User className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
                    <Input
                      id="yourName"
                      type="text"
                      placeholder="Enter your name"
                      value={formData.yourName}
                      onChange={(e) => handleChange("yourName", e.target.value)}
                      className="pl-10"
                      required
                    />
                  </div>
                </div>

                <div className="space-y-2">
                  <Label htmlFor="companyName" className="text-foreground">
                    Company/Business/Shop Name <span className="text-destructive">*</span>
                  </Label>
                  <div className="relative flex items-center gap-2">
                    <Building2 className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground z-10" />
                    <Input
                      id="companyName"
                      type="text"
                      placeholder="Enter business name"
                      value={formData.companyName}
                      onChange={(e) => handleChange("companyName", e.target.value)}
                      className="pl-10 flex-1"
                      required
                    />
                    <button type="button" className="p-1 rounded-full hover:bg-muted text-muted-foreground" aria-label="Info">
                      <Info className="w-4 h-4" />
                    </button>
                  </div>
                </div>

                <div className="space-y-2">
                  <Label htmlFor="pincode" className="text-foreground">
                    Pin Code <span className="text-destructive">*</span>
                  </Label>
                  <div className="relative">
                    <MapPin className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
                    <Input
                      id="pincode"
                      type="text"
                      inputMode="numeric"
                      placeholder="Enter pin code"
                      value={formData.pincode}
                      onChange={(e) => handleChange("pincode", e.target.value.replace(/\D/g, "").slice(0, 6))}
                      className="pl-10"
                      maxLength={6}
                      required
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="space-y-2">
                    <Label htmlFor="state" className="text-foreground">
                      State <span className="text-destructive">*</span>
                    </Label>
                    <Select
                      value={formData.state || " "}
                      onValueChange={(v) => handleChange("state", v === " " ? "" : v)}
                    >
                      <SelectTrigger id="state" className="w-full">
                        <SelectValue placeholder="Select state" />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value=" ">Select state</SelectItem>
                        {stateOptions.map((s) => (
                          <SelectItem key={s.value} value={s.value}>{s.label}</SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="city" className="text-foreground">
                      City <span className="text-destructive">*</span>
                    </Label>
                    <Select
                      value={formData.city || " "}
                      onValueChange={(v) => handleChange("city", v === " " ? "" : v)}
                    >
                      <SelectTrigger id="city" className="w-full">
                        <SelectValue placeholder={formData.state ? "Select city" : "Select state first"} />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value=" ">Select city</SelectItem>
                        {cityOptions.map((c) => (
                          <SelectItem key={c.value} value={c.label}>{c.label}</SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                </div>

                <div className="space-y-2">
                  <Label htmlFor="email" className="text-foreground">
                    Email ID <span className="text-destructive">*</span>
                  </Label>
                  <div className="relative">
                    <Mail className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
                    <Input
                      id="email"
                      type="email"
                      placeholder="Enter your email"
                      value={formData.email}
                      onChange={(e) => handleChange("email", e.target.value)}
                      className="pl-10"
                      required
                    />
                  </div>
                </div>

                <div className="space-y-2">
                  <Label htmlFor="phone" className="text-foreground">
                    Phone Number <span className="text-destructive">*</span>
                  </Label>
                  <div className="relative">
                    <Phone className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
                    <Input
                      id="phone"
                      type="tel"
                      placeholder="+91 XXXXX XXXXX"
                      value={formData.phone}
                      onChange={(e) => handleChange("phone", e.target.value)}
                      className="pl-10"
                      required
                    />
                  </div>
                </div>

                <Button
                  type="submit"
                  size="lg"
                  className="w-full bg-teal-600 hover:bg-teal-700 text-white gap-2 mt-4"
                  disabled={isSubmitting}
                >
                  Verify
                  <Mail className="w-4 h-4" />
                </Button>
              </form>
            </CardContent>
          </Card>
          </>
          )}

          <p className="text-center text-sm text-muted-foreground mt-6">
            <Link to="/" className="hover:text-primary transition-colors">← Back to Home</Link>
          </p>
        </div>
      </div>

      <Footer />
    </div>
  );
};

export default Sell;
