import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { FARMER_PROFILE_SAVED_EVENT } from "@/lib/farmerDashboardNavigation";

/**
 * `farmers.full_name` for the logged-in user (seller registration), for Navbar / global header.
 * Not the same as the email local-part — one account/email can have any registered seller name.
 */
export function useFarmerRegisteredName(
  userId: string | undefined,
  isFarmer: boolean,
  farmerRoleLoading: boolean
) {
  const [fullName, setFullName] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [bump, setBump] = useState(0);

  useEffect(() => {
    const onSaved = () => setBump((b) => b + 1);
    window.addEventListener(FARMER_PROFILE_SAVED_EVENT, onSaved);
    return () => window.removeEventListener(FARMER_PROFILE_SAVED_EVENT, onSaved);
  }, []);

  useEffect(() => {
    if (!userId || farmerRoleLoading || !isFarmer) {
      setFullName(null);
      setLoading(false);
      return;
    }
    let cancelled = false;
    setLoading(true);
    (async () => {
      try {
        const { data, error } = await supabase
          .from("farmers")
          .select("full_name")
          .eq("user_id", userId)
          .maybeSingle();
        if (cancelled) return;
        if (error || !data?.full_name) {
          setFullName(null);
          return;
        }
        const n = String(data.full_name).trim();
        // Dashboard stub row uses full_name "Seller" until step 1 (Personal details) is saved — not a real farmer name.
        if (!n || n.toLowerCase() === "seller") {
          setFullName(null);
          return;
        }
        setFullName(n);
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [userId, isFarmer, farmerRoleLoading, bump]);

  return { fullName, loading };
}
