/**
 * Farmers Near Me — Node.js/Prisma backend logic (reference)
 *
 * This app uses Supabase and the RPC get_farmers_near_me (see supabase/migrations).
 * If you add a Node.js API with Prisma, you can implement the same logic as below.
 *
 * Prisma schema addition for farmers:
 *   model Farmer {
 *     id              String   @id @default(uuid())
 *     userId          String   @map("user_id")
 *     fullName        String   @map("full_name")
 *     farmerDisplayId String   @map("farmer_display_id")
 *     address         String
 *     village         String?
 *     district        String?
 *     latitude        Decimal? @db.Decimal
 *     longitude       Decimal? @db.Decimal
 *     // ... other fields
 *   }
 */

const RADIUS_KM = 50;

interface FarmersNearMeParams {
  userLat: number;
  userLng: number;
  radiusKm?: number;
}

interface FarmerNearMeResult {
  id: string;
  full_name: string;
  farmer_display_id: string;
  village: string | null;
  district: string | null;
  address: string | null;
  contact_number: string | null;
  distance_km: number;
}

/**
 * Haversine formula: distance in km between two (lat, lng) points.
 * Same formula used in Supabase get_farmers_near_me.
 */
function haversineDistanceKm(
  lat1: number,
  lng1: number,
  lat2: number,
  lng2: number
): number {
  const R = 6371; // Earth radius in km
  const dLat = ((lat2 - lat1) * Math.PI) / 180;
  const dLng = ((lng2 - lng1) * Math.PI) / 180;
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos((lat1 * Math.PI) / 180) *
      Math.cos((lat2 * Math.PI) / 180) *
      Math.sin(dLng / 2) *
      Math.sin(dLng / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return R * c;
}

/**
 * Option A: Raw SQL with Haversine in PostgreSQL (recommended for scale).
 * Prisma.$queryRaw — single query, sorted by distance.
 */
export async function getFarmersNearMeRaw(
  prisma: { $queryRaw: (args: unknown) => Promise<unknown[]> },
  { userLat, userLng, radiusKm = RADIUS_KM }: FarmersNearMeParams
): Promise<FarmerNearMeResult[]> {
  const results = await prisma.$queryRaw<FarmerNearMeResult[]>`
    SELECT
      f.id,
      f.full_name,
      f.farmer_display_id,
      f.village,
      f.district,
      f.address,
      f.contact_number,
      ROUND(
        (6371 * acos(
          LEAST(1, GREATEST(-1,
            cos(radians(${userLat})) * cos(radians(f.latitude::float))
            * cos(radians(f.longitude::float) - radians(${userLng}))
            + sin(radians(${userLat})) * sin(radians(f.latitude::float))
          ))
        ))::numeric,
        2
      ) AS distance_km
    FROM farmers f
    WHERE f.latitude IS NOT NULL
      AND f.longitude IS NOT NULL
      AND (6371 * acos(
        LEAST(1, GREATEST(-1,
          cos(radians(${userLat})) * cos(radians(f.latitude::float))
          * cos(radians(f.longitude::float) - radians(${userLng}))
          + sin(radians(${userLat})) * sin(radians(f.latitude::float))
        ))
      )) <= ${radiusKm}
    ORDER BY distance_km ASC
  `;
  return results;
}

/**
 * Option B: Fetch all farmers with lat/lng and filter in Node (small datasets).
 */
export async function getFarmersNearMeInMemory(
  prisma: { farmer: { findMany: (args: unknown) => Promise<Array<{ id: string; fullName: string; farmerDisplayId: string; village: string | null; district: string | null; address: string | null; contactNumber: string | null; latitude: unknown; longitude: unknown }>> } },
  { userLat, userLng, radiusKm = RADIUS_KM }: FarmersNearMeParams
): Promise<FarmerNearMeResult[]> {
  const farmers = await prisma.farmer.findMany({
    where: {
      latitude: { not: null },
      longitude: { not: null },
    },
    select: {
      id: true,
      fullName: true,
      farmerDisplayId: true,
      village: true,
      district: true,
      address: true,
      contactNumber: true,
      latitude: true,
      longitude: true,
    },
  });

  const withDistance = farmers
    .map((f) => {
      const lat = Number(f.latitude);
      const lng = Number(f.longitude);
      const distance_km = Math.round(haversineDistanceKm(userLat, userLng, lat, lng) * 100) / 100;
      return { ...f, distance_km };
    })
    .filter((f) => f.distance_km <= radiusKm)
    .sort((a, b) => a.distance_km - b.distance_km);

  return withDistance.map((f) => ({
    id: f.id,
    full_name: f.fullName,
    farmer_display_id: f.farmerDisplayId,
    village: f.village,
    district: f.district,
    address: f.address,
    contact_number: f.contactNumber,
    distance_km: f.distance_km,
  }));
}
