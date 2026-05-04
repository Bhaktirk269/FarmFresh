/**
 * Karnataka-only locations — this site is for Karnataka farmers only.
 * Used in Navbar, Products, ConsumerDashboard, Sell, FarmerRegister, Farmers by location.
 */

export interface CityOption {
  value: string;
  label: string;
  state?: string;
}

export interface StateOption {
  value: string;
  label: string;
}

// Karnataka only (single state for this platform)
export const INDIAN_STATES: StateOption[] = [
  { value: "karnataka", label: "Karnataka" },
];

// Karnataka cities only
export const INDIAN_CITIES: CityOption[] = [
  { value: "bangalore", label: "Bangalore", state: "Karnataka" },
  { value: "mysore", label: "Mysore", state: "Karnataka" },
  { value: "hubli", label: "Hubli", state: "Karnataka" },
  { value: "mangalore", label: "Mangalore", state: "Karnataka" },
  { value: "belagavi", label: "Belagavi", state: "Karnataka" },
  { value: "dharwad", label: "Dharwad", state: "Karnataka" },
  { value: "shimoga", label: "Shimoga", state: "Karnataka" },
  { value: "tumakuru", label: "Tumakuru", state: "Karnataka" },
  { value: "athani", label: "Athani", state: "Karnataka" },
  { value: "ballari", label: "Ballari", state: "Karnataka" },
  { value: "bijapur", label: "Bijapur", state: "Karnataka" },
  { value: "davangere", label: "Davangere", state: "Karnataka" },
  { value: "gulbarga", label: "Gulbarga", state: "Karnataka" },
  { value: "bidar", label: "Bidar", state: "Karnataka" },
  { value: "raichur", label: "Raichur", state: "Karnataka" },
  { value: "hassan", label: "Hassan", state: "Karnataka" },
  { value: "chitradurga", label: "Chitradurga", state: "Karnataka" },
  { value: "kolar", label: "Kolar", state: "Karnataka" },
  { value: "mandya", label: "Mandya", state: "Karnataka" },
];

// Navbar, Products, ConsumerDashboard: city dropdown (Karnataka only)
export const LOCATION_OPTIONS: CityOption[] = [
  { value: "__all__", label: "Select city" },
  ...INDIAN_CITIES.map((c) => ({ value: c.label, label: c.label, state: c.state })),
];

// For Sell/FarmerRegister: state is always Karnataka; return all Karnataka cities
export function getCitiesByState(stateValue: string): CityOption[] {
  if (stateValue === "karnataka") return INDIAN_CITIES;
  return INDIAN_CITIES;
}

// All city names (for filter matching)
export const CITY_NAMES = INDIAN_CITIES.map((c) => c.label);

/** Example location: Athani, Karnataka (Belagavi district) — for "Find farmers within 50 km" demo */
export const ATHANI_COORDS = { lat: 16.726, lng: 75.064 };
