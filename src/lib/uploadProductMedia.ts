import { supabase } from "@/integrations/supabase/client";

const BUCKET = "product-media";

const PRODUCT_ID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function safeExt(file: File, fallback: string): string {
  const n = file.name.split(".").pop()?.toLowerCase();
  if (n && /^[a-z0-9]{2,5}$/.test(n)) return n === "jpeg" ? "jpg" : n;
  const t = file.type.toLowerCase();
  if (t === "image/jpeg") return "jpg";
  if (t === "image/png") return "png";
  if (t === "image/webp") return "webp";
  if (t === "image/gif") return "gif";
  if (t === "video/mp4") return "mp4";
  if (t === "video/webm") return "webm";
  if (t === "video/quicktime") return "mov";
  return fallback;
}

export type UploadProductMediaResult = {
  primaryImageUrl: string | null;
  extraFeatureEntries: string[];
  error: string | null;
};

/**
 * Uploads listing photos/video/pdf to Supabase Storage and returns the main image URL
 * plus `features` strings: mediaGallery:, mediaVideo:, mediaPdf: (hidden in product UI chips).
 */
export async function uploadProductMediaFiles(opts: {
  userId: string;
  productId: string;
  photos: (File | null)[];
  video: File | null;
  pdf: File | null;
}): Promise<UploadProductMediaResult> {
  const { userId, productId, photos, video, pdf } = opts;
  if (!PRODUCT_ID_RE.test(String(productId))) {
    return {
      primaryImageUrl: null,
      extraFeatureEntries: [],
      error: "Invalid product id — photos were not uploaded. Save the product again from the farmer form.",
    };
  }
  const base = `${userId}/${productId}`;
  const extraFeatureEntries: string[] = [];

  let primarySlot = -1;
  if (photos[5]) primarySlot = 5;
  else for (let i = 0; i < 5; i++) if (photos[i]) primarySlot = i;

  const uploadOne = async (path: string, file: File) => {
    const { error } = await supabase.storage.from(BUCKET).upload(path, file, {
      upsert: true,
      contentType: file.type || undefined,
    });
    return error;
  };

  let primaryImageUrl: string | null = null;

  for (let i = 0; i < 6; i++) {
    const f = photos[i];
    if (!f) continue;
    const ext = safeExt(f, "jpg");
    const path = `${base}/photo-${i}.${ext}`;
    const err = await uploadOne(path, f);
    if (err) {
      return {
        primaryImageUrl: null,
        extraFeatureEntries: [],
        error: err.message?.includes("Bucket not found")
          ? "Storage bucket missing: run migration 20260328100000_product_media_storage.sql in Supabase SQL Editor."
          : err.message || "Upload failed",
      };
    }
    const { data } = supabase.storage.from(BUCKET).getPublicUrl(path);
    const url = data.publicUrl;
    // Always store photos in features so buyer + farmer UI can show the uploaded image
    // even if image_url update is blocked or empty.
    extraFeatureEntries.push(`mediaGallery:${url}`);
    if (primarySlot === i) primaryImageUrl = url;
  }

  // If we couldn't determine primary from slots, pick the first gallery image
  if (!primaryImageUrl && extraFeatureEntries.length) {
    const entry = extraFeatureEntries.find((e) => e.startsWith("mediaGallery:"));
    if (entry) primaryImageUrl = entry.slice("mediaGallery:".length);
  }

  if (video) {
    const ext = safeExt(video, "mp4");
    const path = `${base}/video.${ext}`;
    const err = await uploadOne(path, video);
    if (err) {
      return {
        primaryImageUrl,
        extraFeatureEntries,
        error: err.message || "Video upload failed",
      };
    }
    const { data } = supabase.storage.from(BUCKET).getPublicUrl(path);
    extraFeatureEntries.push(`mediaVideo:${data.publicUrl}`);
  }

  if (pdf) {
    const path = `${base}/brochure.pdf`;
    const err = await uploadOne(path, pdf);
    if (err) {
      return {
        primaryImageUrl,
        extraFeatureEntries,
        error: err.message || "PDF upload failed",
      };
    }
    const { data } = supabase.storage.from(BUCKET).getPublicUrl(path);
    extraFeatureEntries.push(`mediaPdf:${data.publicUrl}`);
  }

  return { primaryImageUrl, extraFeatureEntries, error: null };
}
