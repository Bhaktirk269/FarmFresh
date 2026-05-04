/** Karnataka maize types — farmer selection + buyer-facing detail cards. */
export type MaizeTypeId =
  | "field-grain"
  | "sweet-corn"
  | "baby-corn"
  | "popcorn"
  | "fodder"
  | "qpm";

export interface MaizeTypeRow {
  feature: string;
  details: string;
}

export interface MaizeKarnatakaType {
  id: MaizeTypeId;
  /** Short label for selects */
  shortLabel: string;
  /** Full title */
  title: string;
  emoji: string;
  typeSummary: string;
  primaryUse: string;
  table: MaizeTypeRow[];
  buyers: string;
}

export const MAIZE_KARNATAKA_TYPES: MaizeKarnatakaType[] = [
  {
    id: "field-grain",
    shortLabel: "Field / Grain Maize",
    title: "Field / Grain Maize",
    emoji: "🌽",
    typeSummary: "Hybrid & Composite",
    primaryUse: "Animal feed, poultry, flour, starch industry",
    table: [
      { feature: "Plant height", details: "6–8 ft" },
      { feature: "Cob length", details: "8–12 inches" },
      { feature: "Kernel color", details: "Yellow / Orange-yellow" },
      { feature: "Kernel type", details: "Dent (indent on top)" },
      { feature: "Maturity", details: "90–110 days" },
      { feature: "Season", details: "Kharif, Rabi, Summer" },
      { feature: "Yield", details: "40–60 q/ha" },
      { feature: "Water need", details: "Medium (irrigated or rainfed)" },
      { feature: "Best varieties", details: "Deccan 103, DMH 1, DMH 2, NAC 6002" },
    ],
    buyers: "Poultry farms, flour mills, starch factories",
  },
  {
    id: "sweet-corn",
    shortLabel: "Sweet Corn",
    title: "Sweet Corn",
    emoji: "🍬",
    typeSummary: "Hybrid only",
    primaryUse: "Fresh vegetable market, supermarkets, restaurants",
    table: [
      { feature: "Plant height", details: "5–7 ft" },
      { feature: "Cob length", details: "7–9 inches" },
      { feature: "Kernel color", details: "Bright yellow / Bicolor" },
      { feature: "Kernel type", details: "Wrinkled when dry (high sugar)" },
      { feature: "Maturity", details: "70–85 days" },
      { feature: "Season", details: "All 3 seasons (best in Rabi)" },
      { feature: "Yield", details: "80–120 q/ha (fresh cob weight)" },
      { feature: "Water need", details: "High — needs regular irrigation" },
      { feature: "Best varieties", details: "Sweet corn hybrids (private brands)" },
    ],
    buyers: "Vegetable vendors, hotels, food processors",
  },
  {
    id: "baby-corn",
    shortLabel: "Baby Corn",
    title: "Baby Corn",
    emoji: "👶",
    typeSummary: "Hybrid",
    primaryUse: "Export, restaurants, canned food industry",
    table: [
      { feature: "Plant height", details: "4–6 ft" },
      { feature: "Cob length", details: "2–4 inches (harvested young)" },
      { feature: "Kernel color", details: "Pale white-yellow (immature)" },
      { feature: "Kernel type", details: "Soft, no hard kernel formed yet" },
      { feature: "Maturity", details: "45–55 days (very early harvest)" },
      { feature: "Season", details: "All seasons — 3 crops/year possible" },
      { feature: "Yield", details: "10–15 q/ha (baby cobs only)" },
      { feature: "Water need", details: "Medium" },
      { feature: "Best varieties", details: "VL-42, HM-4" },
    ],
    buyers: "Exporters, star hotels, packaged food companies",
  },
  {
    id: "popcorn",
    shortLabel: "Popcorn Maize",
    title: "Popcorn Maize",
    emoji: "💥",
    typeSummary: "Open pollinated / Specialty hybrid",
    primaryUse: "Snack food industry, direct retail",
    table: [
      { feature: "Plant height", details: "4–6 ft (shorter than field maize)" },
      { feature: "Cob length", details: "5–7 inches" },
      { feature: "Kernel color", details: "White or Yellow" },
      { feature: "Kernel type", details: "Flint (very hard, round, smooth)" },
      { feature: "Maturity", details: "90–100 days" },
      { feature: "Season", details: "Kharif, Rabi" },
      { feature: "Yield", details: "20–30 q/ha" },
      { feature: "Water need", details: "Low–Medium (tolerates dryness)" },
      { feature: "Best varieties", details: "Pearl white popcorn, Yellow popcorn types" },
    ],
    buyers: "Snack food companies, multiplex suppliers",
  },
  {
    id: "fodder",
    shortLabel: "Fodder Maize",
    title: "Fodder Maize",
    emoji: "🌾",
    typeSummary: "Composite / Open pollinated",
    primaryUse: "Green fodder for cattle, silage making",
    table: [
      { feature: "Plant height", details: "8–12 ft (tallest type)" },
      { feature: "Cob length", details: "Small or no cob — plant harvested whole" },
      { feature: "Kernel color", details: "Not relevant — whole plant is used" },
      { feature: "Kernel type", details: "Not applicable" },
      { feature: "Maturity", details: "55–65 days (harvested green)" },
      { feature: "Season", details: "All seasons" },
      { feature: "Yield", details: "300–500 q/ha (green biomass)" },
      { feature: "Water need", details: "Medium–High" },
      { feature: "Best varieties", details: "African tall, J-1006" },
    ],
    buyers: "Dairy farms, cattle owners, silage contractors",
  },
  {
    id: "qpm",
    shortLabel: "QPM (Quality Protein Maize)",
    title: "QPM — Quality Protein Maize",
    emoji: "🧬",
    typeSummary: "Hybrid",
    primaryUse: "Human nutrition, poultry with better protein value",
    table: [
      { feature: "Plant height", details: "6–8 ft" },
      { feature: "Cob length", details: "8–10 inches" },
      { feature: "Kernel color", details: "Yellow (slightly pale)" },
      { feature: "Kernel type", details: "Semi-dent" },
      { feature: "Maturity", details: "90–100 days" },
      { feature: "Season", details: "Kharif, Rabi" },
      { feature: "Yield", details: "45–55 q/ha" },
      { feature: "Water need", details: "Medium" },
      { feature: "Best varieties", details: "HQPM-1, HQPM-5" },
    ],
    buyers: "Poultry industry, nutrition programs, food processors",
  },
];

const byId = new Map(MAIZE_KARNATAKA_TYPES.map((t) => [t.id, t]));

export function getMaizeKarnatakaType(id: string): MaizeKarnatakaType | undefined {
  return byId.get(id as MaizeTypeId);
}

/** Buyer tips by maize type id (optional footer). */
export const MAIZE_BUYER_TIPS: string[] = [
  "High volume grain → Field maize (e.g. Deccan 103, NAC 6002)",
  "Fresh market profit → Sweet corn",
  "Premium export income → Baby corn",
  "Cattle feeding → Fodder maize",
  "Snack supply contracts → Popcorn",
  "Nutritious feed → QPM maize",
];
