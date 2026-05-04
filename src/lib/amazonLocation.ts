/**
 * Amazon Location Service integration for reverse geocoding (coordinates → address).
 * Uses the REST API with an API key so it works in the browser without Node-only SDK deps.
 * Used for "Deliver to" style features and farmer dashboard location.
 *
 * Prerequisites:
 * 1. Create a Place index in AWS Console (Amazon Location Service) with a data provider (e.g. Esri).
 * 2. Create an API key and allow access to the Place index (Places action: SearchPlaceIndexForPosition).
 * 3. Set env: VITE_AWS_LOCATION_PLACE_INDEX_NAME, VITE_AWS_LOCATION_API_KEY, VITE_AWS_REGION
 *
 * Optional: For Node/backend you can use @aws-sdk/client-location + amazon-location-utilities-auth-helper
 * and getLocationClient() from a separate server-side module.
 */

const PLACE_INDEX_NAME = import.meta.env.VITE_AWS_LOCATION_PLACE_INDEX_NAME ?? "";
const API_KEY = import.meta.env.VITE_AWS_LOCATION_API_KEY ?? "";
const REGION = import.meta.env.VITE_AWS_REGION ?? "ap-south-1";

/**
 * Initialize the Location Client using an API Key (for reference / server-side use).
 * In the browser we use fetch() to call the REST API directly to avoid Node-only SDK deps.
 * If you have a Node/Next.js API route, you can use:
 *   import { LocationClient, SearchPlaceIndexForPositionCommand } from "@aws-sdk/client-location";
 *   import { withAPIKey } from "@aws/amazon-location-utilities-auth-helper";
 *   const authHelper = withAPIKey(API_KEY, REGION);
 *   const client = new LocationClient(authHelper.getClientConfig());
 */
export function getLocationClientConfig(): { apiKey: string; region: string; placeIndexName: string } | null {
  if (!API_KEY || !REGION || !PLACE_INDEX_NAME) return null;
  return { apiKey: API_KEY, region: REGION, placeIndexName: PLACE_INDEX_NAME };
}

/**
 * Result of reverse geocoding: human-readable address parts (like Amazon "Deliver to").
 */
export interface ReverseGeocodeResult {
  addressNumber?: string;
  street?: string;
  municipality?: string;   // city / town
  subRegion?: string;       // district / county
  region?: string;          // state
  postalCode?: string;     // zip / pincode
  country?: string;
  label?: string;          // full formatted address string
}

/** Response shape from Amazon Location SearchPlaceIndexForPosition (REST) */
interface PlaceAddress {
  AddressNumber?: string;
  Street?: string;
  Municipality?: string;
  SubRegion?: string;
  Region?: string;
  PostalCode?: string;
  Country?: string;
}

interface PlaceResult {
  Place?: {
    Address?: PlaceAddress;
    Label?: string;
  };
}

function mapPlaceToResult(place: PlaceResult): ReverseGeocodeResult | null {
  if (!place?.Place?.Address) return null;
  const a = place.Place.Address;
  return {
    addressNumber: a.AddressNumber,
    street: a.Street,
    municipality: a.Municipality,
    subRegion: a.SubRegion,
    region: a.Region,
    postalCode: a.PostalCode,
    country: a.Country,
    label: place.Place?.Label,
  };
}

/**
 * Reverse geocoding: convert latitude/longitude to a human-readable address
 * (like the "Deliver to" feature on Amazon).
 * Uses Amazon Location Service REST API with API key.
 *
 * @param latitude - Latitude
 * @param longitude - Longitude
 * @returns Address parts (city, postalCode, etc.) or null if not configured or request fails
 */
export async function reverseGeocode(
  latitude: number,
  longitude: number
): Promise<ReverseGeocodeResult | null> {
  if (!API_KEY || !REGION || !PLACE_INDEX_NAME) return null;

  const url = new URL(
    `https://places.geo.${REGION}.amazonaws.com/places/v0/indexes/${PLACE_INDEX_NAME}/search/position`
  );
  url.searchParams.set("key", API_KEY);

  try {
    const res = await fetch(url.toString(), {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        Position: [longitude, latitude],
        MaxResults: 1,
      }),
    });
    if (!res.ok) return null;
    const data = (await res.json()) as { Results?: PlaceResult[] };
    const first = data.Results?.[0];
    return first ? mapPlaceToResult(first) : null;
  } catch {
    return null;
  }
}

/**
 * Check if Amazon Location is configured (API key and place index name set).
 */
export function isAmazonLocationConfigured(): boolean {
  return Boolean(API_KEY && REGION && PLACE_INDEX_NAME);
}

/**
 * Free fallback: reverse geocode using OpenStreetMap Nominatim (no API key).
 * Use when Amazon Location is not configured. Respects Nominatim usage policy (1 req/s, identify app).
 */
export async function reverseGeocodeNominatim(
  latitude: number,
  longitude: number
): Promise<ReverseGeocodeResult | null> {
  const url = new URL("https://nominatim.openstreetmap.org/reverse");
  url.searchParams.set("lat", String(latitude));
  url.searchParams.set("lon", String(longitude));
  url.searchParams.set("format", "jsonv2");
  url.searchParams.set("addressdetails", "1");

  try {
    const res = await fetch(url.toString(), {
      method: "GET",
      headers: {
        "Accept": "application/json",
        "User-Agent": "FarmFreshConnect/1.0 (delivery location lookup)",
      },
    });
    if (!res.ok) return null;
    const data = (await res.json()) as {
      address?: {
        city?: string;
        town?: string;
        village?: string;
        municipality?: string;
        county?: string;
        state?: string;
        postcode?: string;
        country?: string;
      };
      display_name?: string;
    };
    const a = data.address;
    if (!a) return null;
    const municipality = a.city ?? a.town ?? a.village ?? a.municipality ?? a.county;
    return {
      municipality: municipality ?? undefined,
      subRegion: a.county,
      region: a.state,
      postalCode: a.postcode,
      country: a.country,
      label: data.display_name,
    };
  } catch {
    return null;
  }
}
