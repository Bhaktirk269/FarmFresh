import { useState, useEffect, useCallback } from "react";
import { Link, useSearchParams } from "react-router-dom";
import Navbar from "@/components/Navbar";
import Footer from "@/components/Footer";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Button } from "@/components/ui/button";
import { MapPin, Phone, Loader2, AlertCircle, Navigation } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { INDIAN_CITIES, ATHANI_COORDS } from "@/data/indianLocations";
import { toast } from "sonner";
import {
  reverseGeocode,
  reverseGeocodeNominatim,
  isAmazonLocationConfigured,
  type ReverseGeocodeResult,
} from "@/lib/amazonLocation";

const STORAGE_KEY = "farmfresh_selected_city";

interface FarmerByCity {
  id: string;
  full_name: string;
  farmer_display_id: string;
  village: string | null;
  district: string | null;
  city: string | null;
  state: string | null;
  address: string | null;
  contact_number: string | null;
  distance_km?: number;
}

const CITY_OPTIONS = [
  { value: "__all__", label: "All Karnataka" },
  ...INDIAN_CITIES.map((c) => ({ value: c.label, label: c.label })),
];

const FarmersNearMe = () => {
  const [searchParams, setSearchParams] = useSearchParams();
  const cityFromUrl = searchParams.get("city")?.trim() || null;
  const [selectedCity, setSelectedCity] = useState<string>(() => {
    if (cityFromUrl) return cityFromUrl;
    if (typeof localStorage !== "undefined") {
      const saved = localStorage.getItem(STORAGE_KEY);
      if (saved && saved !== "__all__") return saved;
    }
    return "Athani";
  });

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [farmers, setFarmers] = useState<FarmerByCity[]>([]);
  const [useGeo, setUseGeo] = useState(false);
  const [geoLoading, setGeoLoading] = useState(false);
  const [buyerAddress, setBuyerAddress] = useState<ReverseGeocodeResult | null>(null);
  const [buyerCoords, setBuyerCoords] = useState<{ lat: number; lng: number } | null>(null);

  const handleCityChange = (value: string) => {
    setUseGeo(false);
    setBuyerAddress(null);
    setBuyerCoords(null);
    setSelectedCity(value);
    if (value && value !== "__all__") {
      localStorage.setItem(STORAGE_KEY, value);
      setSearchParams({ city: value });
    } else {
      localStorage.removeItem(STORAGE_KEY);
      setSearchParams({});
    }
  };

  useEffect(() => {
    const city = searchParams.get("city")?.trim();
    if (city) setSelectedCity(city);
  }, [searchParams]);

  const fetchByCity = useCallback(async () => {
    setLoading(true);
    setError(null);
    let query = supabase
      .from("farmers")
      .select("id, full_name, farmer_display_id, village, district, city, state, address, contact_number")
      .order("full_name");
    if (selectedCity && selectedCity !== "__all__") {
      if (selectedCity === "Athani" || selectedCity === "Athni") {
        query = query.or("city.eq.Athani,city.eq.Athni");
      } else {
        query = query.eq("city", selectedCity);
      }
    }
    const { data, error: fetchError } = await query;
    if (fetchError) setError(fetchError.message);
    else setFarmers((data as FarmerByCity[]) ?? []);
    setLoading(false);
  }, [selectedCity]);

  const fetchByGeo = useCallback(async (lat: number, lng: number, radiusKm = 50) => {
    setGeoLoading(true);
    setError(null);
    const { data, error: rpcError } = await supabase.rpc("get_farmers_near_me", {
      radius_km: radiusKm,
      user_lat: lat,
      user_lng: lng,
    });
    setGeoLoading(false);
    if (rpcError) {
      setError(rpcError.message);
      setFarmers([]);
      return;
    }
    setFarmers((data as (FarmerByCity & { distance_km: number })[]) ?? []);
    setUseGeo(true);
  }, []);

  const handleUseMyLocation = async () => {
    if (!navigator.geolocation) {
      toast.error("Geolocation is not supported by your browser.");
      return;
    }
    setGeoLoading(true);
    setError(null);
    setBuyerAddress(null);
    setBuyerCoords(null);
    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        const lat = pos.coords.latitude;
        const lng = pos.coords.longitude;
        setBuyerCoords({ lat, lng });
        // Same method as farmers: reverse geocode to get city, zip, address (works for any location)
        const result = isAmazonLocationConfigured()
          ? await reverseGeocode(lat, lng)
          : await reverseGeocodeNominatim(lat, lng);
        if (result) {
          setBuyerAddress(result);
          toast.success("Location found. Showing farmers near you.");
        }
        await fetchByGeo(lat, lng);
      },
      () => {
        setGeoLoading(false);
        toast.error("Could not get your location. Using default (Athani).");
        fetchByGeo(ATHANI_COORDS.lat, ATHANI_COORDS.lng);
      }
    );
  };

  useEffect(() => {
    if (useGeo) return;
    fetchByCity();
  }, [selectedCity, useGeo, fetchByCity]);

  const locationLabel = useGeo ? "Near you (by distance)" : (selectedCity && selectedCity !== "__all__" ? selectedCity : "Karnataka");

  return (
    <div className="min-h-screen bg-background">
      <Navbar />

      <main className="pt-20 pb-12 container mx-auto px-4">
        <div className="max-w-3xl mx-auto">
          <h1 className="font-serif text-2xl md:text-3xl font-bold text-foreground mb-2">
            Find farmers by location
          </h1>
          <p className="text-muted-foreground mb-6">
            Select a city to see farmers you can connect with in Karnataka.
          </p>

          <div className="mb-6 flex flex-col sm:flex-row gap-3">
            <div>
              <p className="text-sm text-muted-foreground mb-2">Select city</p>
              <Select value={selectedCity} onValueChange={handleCityChange}>
                <SelectTrigger className="w-full sm:w-[220px]">
                  <SelectValue placeholder="Select city" />
                </SelectTrigger>
                <SelectContent>
                  {CITY_OPTIONS.map((opt) => (
                    <SelectItem key={opt.value} value={opt.value}>{opt.label}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="flex items-end">
              <Button variant="outline" onClick={handleUseMyLocation} disabled={geoLoading} className="gap-2">
                {geoLoading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Navigation className="w-4 h-4" />}
                Use my location
              </Button>
            </div>
          </div>

          {/* Buyer's address (same geocoding as farmers – works for any location) */}
          {(buyerAddress || buyerCoords) && (
            <Card className="mb-6 border-border bg-muted/20">
              <CardHeader className="pb-2">
                <CardTitle className="font-serif text-base flex items-center gap-2">
                  <MapPin className="w-4 h-4 text-primary" />
                  Your location
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-1 text-sm">
                <p className="text-foreground">
                  <span className="text-muted-foreground">City: </span>
                  {buyerAddress?.municipality ?? buyerAddress?.region ?? "—"}
                </p>
                <p className="text-foreground">
                  <span className="text-muted-foreground">Zip / Pincode: </span>
                  {buyerAddress?.postalCode ?? "—"}
                </p>
                {buyerAddress?.label && (
                  <p className="text-muted-foreground pt-1">{buyerAddress.label}</p>
                )}
                {buyerCoords && (
                  <p className="text-xs text-muted-foreground pt-1">
                    Coordinates: {buyerCoords.lat.toFixed(5)}, {buyerCoords.lng.toFixed(5)}
                  </p>
                )}
              </CardContent>
            </Card>
          )}

          {!isAmazonLocationConfigured() && (buyerAddress || buyerCoords) && (
            <p className="text-xs text-muted-foreground mb-4 flex items-center gap-1">
              <AlertCircle className="w-3 h-3 shrink-0" />
              Using free geocoding. Works for any address. Optional: set VITE_AWS_LOCATION_* in .env for Amazon Location.
            </p>
          )}

          {error && (
            <div className="flex items-start gap-2 p-4 rounded-lg bg-destructive/10 text-destructive mb-6">
              <AlertCircle className="w-5 h-5 shrink-0 mt-0.5" />
              <p className="text-sm">{error}</p>
            </div>
          )}

          {loading && (
            <div className="flex items-center gap-2 text-muted-foreground py-8">
              <Loader2 className="w-5 h-5 animate-spin" />
              Loading farmers…
            </div>
          )}

          {!loading && farmers.length === 0 && (
            <Card className="border-border">
              <CardContent className="pt-6">
                <p className="text-muted-foreground text-center">
                  {selectedCity && selectedCity !== "__all__"
                    ? `No farmers registered in ${selectedCity} yet.`
                    : "No Karnataka farmers registered yet."}
                </p>
              </CardContent>
            </Card>
          )}

          {!loading && farmers.length > 0 && (
            <div className="space-y-4">
              <p className="text-sm font-medium text-foreground">
                {farmers.length} farmer{farmers.length !== 1 ? "s" : ""} in {locationLabel}
              </p>
              <div className="grid gap-4">
                {farmers.map((farmer) => (
                  <Card key={farmer.id} className="border-border shadow-sm">
                    <CardHeader className="pb-2">
                      <CardTitle className="font-serif text-lg flex items-center gap-2">
                        <MapPin className="w-5 h-5 text-primary" />
                        {farmer.full_name}
                        <span className="text-sm font-normal text-muted-foreground">
                          ({farmer.farmer_display_id})
                        </span>
                      </CardTitle>
                    </CardHeader>
                    <CardContent className="space-y-1 text-sm">
                      {(farmer.village || farmer.district || farmer.city) && (
                        <p className="text-foreground">
                          {farmer.city && <span className="font-medium">{farmer.city}</span>}
                          {farmer.village && (
                            <>{farmer.city ? " · " : ""}<span className="font-medium">Village:</span> {farmer.village}</>
                          )}
                          {farmer.district && (
                            <>{" · "}<span className="font-medium">District:</span> {farmer.district}</>
                          )}
                        </p>
                      )}
                      {"distance_km" in farmer && farmer.distance_km != null && (
                        <p className="text-sm text-primary font-medium">{Number(farmer.distance_km).toFixed(1)} km away</p>
                      )}
                      {farmer.address && (
                        <p className="text-muted-foreground">{farmer.address}</p>
                      )}
                      {farmer.contact_number && (
                        <p className="flex items-center gap-2 text-muted-foreground">
                          <Phone className="w-4 h-4" />
                          {farmer.contact_number}
                        </p>
                      )}
                      <Link to={`/products?farmer=${farmer.id}${farmer.city ? `&city=${encodeURIComponent(farmer.city)}` : ""}`}>
                        <Button variant="outline" size="sm" className="mt-2">
                          View products
                        </Button>
                      </Link>
                    </CardContent>
                  </Card>
                ))}
              </div>
            </div>
          )}
        </div>
      </main>

      <Footer />
    </div>
  );
};

export default FarmersNearMe;
