/** Buyer/seller UI: resolve listing photo from DB row (image_url + mediaGallery in features). */

/** Coerce PostgREST / legacy shapes to string[] so mediaGallery:* entries are not dropped. */
export function normalizeProductFeatures(raw: unknown): string[] {
  if (raw == null) return [];
  if (Array.isArray(raw)) {
    return raw.map((x) => (typeof x === "string" ? x : x != null ? String(x) : "")).filter((s) => s.length > 0);
  }
  if (typeof raw === "string") {
    const s = raw.trim();
    if (!s) return [];
    if (s.startsWith("{") || s.startsWith("[")) {
      try {
        return normalizeProductFeatures(JSON.parse(s) as unknown);
      } catch {
        return [s];
      }
    }
    return [s];
  }
  if (typeof raw === "object") {
    const o = raw as Record<string, unknown>;
    const numericKeys = Object.keys(o)
      .filter((k) => /^\d+$/.test(k))
      .sort((a, b) => Number(a) - Number(b));
    if (numericKeys.length > 0) {
      return numericKeys.map((k) => String(o[k] ?? "")).filter((s) => s.length > 0);
    }
    return Object.values(o)
      .filter((v): v is string => typeof v === "string" && v.length > 0);
  }
  return [];
}

export function getGalleryUrlsFromFeatures(features: string[] | null | undefined | unknown): string[] {
  const arr = normalizeProductFeatures(features);
  if (!arr.length) return [];
  return arr.filter((f) => f.startsWith("mediaGallery:")).map((f) => f.slice("mediaGallery:".length));
}

export function getListingImageUrl(
  imageUrl: string | null | undefined,
  features: string[] | null | undefined | unknown,
  fallback: string
): string {
  const t = imageUrl?.trim();
  if (t) return t;
  const firstGallery = getGalleryUrlsFromFeatures(features)[0];
  if (firstGallery?.trim()) return firstGallery.trim();
  return fallback;
}

export function collectAllProductPhotoUrls(
  imageUrl: string | null | undefined,
  features: string[] | null | undefined | unknown
): string[] {
  const out: string[] = [];
  const add = (u: string) => {
    const x = u.trim();
    if (x && !out.includes(x)) out.push(x);
  };
  if (imageUrl?.trim()) add(imageUrl.trim());
  for (const u of getGalleryUrlsFromFeatures(features)) add(u);
  return out;
}
