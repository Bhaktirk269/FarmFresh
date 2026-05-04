/**
 * Shared product spec options — must match exactly what sellers can select
 * in the farmer/seller product block (FarmerRegister). Used on the buyers
 * page so filter options are the same as what was added on the product.
 */

// Same as FarmerRegister: rice sub-categories (mapped categories)
export const RICE_SUB_CATEGORIES = [
  "Basmati Rice",
  "Brown Basmati Rice",
  "Polished Rice",
  "Swarna Rice",
];

// Same as FarmerRegister: cereal product types
export const CEREAL_PRODUCT_TYPES = [
  { value: "wheat", label: "Wheat" },
  { value: "rice", label: "Rice" },
  { value: "maize", label: "Maize" },
  { value: "other", label: "Other" },
] as const;

// Wheat types (from seller wheat specs)
export const WHEAT_TYPE_LABELS = [
  "Sharbati", "Desi Wheat", "Khapli", "Lokwan", "Milling Wheat",
  "Red Wheat", "MP Wheat", "Durum", "Soft Wheat", "Other",
];

// Processing type options (from seller rice/polished/swarna specs — merged for buyer filter)
export const PROCESSING_TYPE_OPTIONS = [
  { value: "raw", label: "Raw" },
  { value: "parboiled", label: "Parboiled" },
  { value: "steam", label: "Steam" },
  { value: "golden-sella", label: "Golden Sella" },
  { value: "creamy-sella", label: "Creamy Sella" },
  { value: "white-sella", label: "White Sella" },
  { value: "parboiled-sella", label: "Parboiled (Sella)" },
  { value: "brown", label: "Brown" },
  { value: "other", label: "Other" },
];

// Broken percentage/ratio (from seller polished rice, brown basmati, swarna)
export const BROKEN_RATIO_OPTIONS = [
  "100%", "25%", "15%", "10%", "5%", "2%", "<1%",
  "Nil Broken", "Up to 2%", "Up to 5%", "Up to 10%", "Up to 25%",
  "25% Broken", "10% Broken", "5% Broken",
];

// Cleaning process (same as seller sortex field)
export const CLEANING_PROCESS_OPTIONS = [
  { value: "sortex", label: "Sortex" },
  { value: "non-sortex", label: "Non-Sortex" },
];

// Quantity units (same as seller)
export const QUANTITY_UNITS = [
  { value: "kg", label: "Kg" },
];

/**
 * "I am interested in" options for buyer filter — same as seller product block.
 * Depends on search term: rice -> rice sub-categories; wheat -> wheat types; cereals -> cereal types + rice.
 */
export function getInterestedInOptionsForSearch(searchTerm: string): string[] {
  const q = searchTerm.trim().toLowerCase();
  if (q.includes("rice")) return [...RICE_SUB_CATEGORIES];
  if (q.includes("wheat")) return [...WHEAT_TYPE_LABELS];
  if (q.includes("cereals") || q.includes("cereal")) {
    return [...CEREAL_PRODUCT_TYPES.map((t) => t.label), ...RICE_SUB_CATEGORIES];
  }
  if (q.includes("maize")) {
    return [
      "Field / Grain Maize",
      "Sweet Corn",
      "Baby Corn",
      "Popcorn Maize",
      "Fodder Maize",
      "QPM Maize",
      "Maize",
    ];
  }
  return [...RICE_SUB_CATEGORIES, ...CEREAL_PRODUCT_TYPES.map((t) => t.label)];
}
