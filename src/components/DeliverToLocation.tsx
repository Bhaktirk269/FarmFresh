/**
 * Amazon-style "Deliver to" location component for the farmer dashboard.
 * Gets the user's current browser location and displays city and zip code
 * using Amazon Location Service reverse geocoding.
 */

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { MapPin, Loader2, Navigation, AlertCircle } from "lucide-react";
import {
  reverseGeocode,
  reverseGeocodeNominatim,
  isAmazonLocationConfigured,
  type ReverseGeocodeResult,
} from "@/lib/amazonLocation";
import { toast } from "sonner";

export function DeliverToLocation() {
  const [loading, setLoading] = useState(false);
  const [address, setAddress] = useState<ReverseGeocodeResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [coords, setCoords] = useState<{ lat: number; lng: number } | null>(null);

  const handleGetLocation = async () => {
    setError(null);
    setAddress(null);
    setCoords(null);

    if (!navigator.geolocation) {
      setError("Geolocation is not supported by your browser.");
      toast.error("Geolocation not supported");
      return;
    }

    setLoading(true);
    navigator.geolocation.getCurrentPosition(
      async (position) => {
        const lat = position.coords.latitude;
        const lng = position.coords.longitude;
        setCoords({ lat, lng });

        if (isAmazonLocationConfigured()) {
          const result = await reverseGeocode(lat, lng);
          if (result) {
            setAddress(result);
            toast.success("Location retrieved");
          } else {
            setError("Could not resolve address for this location.");
            toast.error("Reverse geocoding failed");
          }
        } else {
          // Fallback: use free OpenStreetMap Nominatim when Amazon Location is not configured
          const result = await reverseGeocodeNominatim(lat, lng);
          if (result) {
            setAddress(result);
            toast.success("Location retrieved");
          } else {
            setAddress({
              municipality: undefined,
              postalCode: undefined,
              label: `${lat.toFixed(5)}, ${lng.toFixed(5)}`,
            });
            setError("Could not resolve address for this location. You can set AWS Location in .env for more accurate results.");
          }
        }
        setLoading(false);
      },
      (err) => {
        setLoading(false);
        const message =
          err.code === 1
            ? "Location permission denied."
            : err.code === 2
              ? "Location unavailable."
              : "Could not get your location.";
        setError(message);
        toast.error(message);
      }
    );
  };

  const city = address?.municipality ?? address?.region ?? "—";
  const zip = address?.postalCode ?? "—";

  return (
    <Card className="border-border">
      <CardHeader className="pb-2">
        <CardTitle className="font-serif text-lg flex items-center gap-2">
          <MapPin className="w-5 h-5 text-primary" />
          Deliver to
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-4">
        {!isAmazonLocationConfigured() && (
          <p className="text-sm text-muted-foreground flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0" />
            Using free geocoding. Optional: set VITE_AWS_LOCATION_* in .env for Amazon Location.
          </p>
        )}
        <Button
          variant="default"
          className="w-full sm:w-auto gap-2"
          onClick={handleGetLocation}
          disabled={loading}
        >
          {loading ? (
            <Loader2 className="w-4 h-4 animate-spin" />
          ) : (
            <Navigation className="w-4 h-4" />
          )}
          Get my location
        </Button>

        {error && (
          <p className="text-sm text-destructive flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0" />
            {error}
          </p>
        )}

        {(address || coords) && (
          <div className="rounded-lg border border-border bg-muted/30 p-4 space-y-2">
            <p className="text-sm font-medium text-foreground">City</p>
            <p className="text-foreground">{city}</p>
            <p className="text-sm font-medium text-foreground mt-2">Zip / Pincode</p>
            <p className="text-foreground">{zip}</p>
            {address?.label && (
              <>
                <p className="text-sm font-medium text-foreground mt-2">Address</p>
                <p className="text-sm text-muted-foreground">{address.label}</p>
              </>
            )}
            {coords && (
              <p className="text-xs text-muted-foreground mt-2">
                Coordinates: {coords.lat.toFixed(5)}, {coords.lng.toFixed(5)}
              </p>
            )}
          </div>
        )}
      </CardContent>
    </Card>
  );
}

export default DeliverToLocation;
