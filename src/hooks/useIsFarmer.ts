import { useEffect, useState } from "react";
import { useAuth } from "@/hooks/useAuth";
import { supabase } from "@/integrations/supabase/client";

/**
 * Returns whether the current user is a farmer (seller).
 * Cart and checkout are for buyers only; farmers should not see or use them.
 */
export function useIsFarmer() {
  const { user } = useAuth();
  const [isFarmer, setIsFarmer] = useState(false);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!user) {
      setIsFarmer(false);
      setLoading(false);
      return;
    }

    // Critical: after login, session `user` becomes defined while the farmers query is still in flight.
    // Without setting loading true here, loading stayed false from the previous "!user" pass and /sell
    // briefly showed seller registration (including "Create account") even for existing farmers.
    setLoading(true);

    let cancelled = false;
    const farmerRowQuery = () =>
      supabase.from("farmers").select("id").eq("user_id", user.id).maybeSingle();
    const farmerRoleQuery = () =>
      supabase.from("user_roles").select("role").eq("user_id", user.id).eq("role", "farmer").maybeSingle();

    const run = async () => {
      try {
        const [{ data: farmerRow }, { data: roleRow }] = await Promise.all([
          farmerRowQuery(),
          farmerRoleQuery(),
        ]);
        let hasFarmer = !!farmerRow;

        // Short retry: right after signup / Sell flow, farmers row may lag behind user_roles
        if (!hasFarmer && !cancelled) {
          await new Promise((r) => setTimeout(r, 450));
          if (!cancelled) {
            const retry = await farmerRowQuery();
            hasFarmer = !!retry.data;
          }
        }

        const hasSellerRole = !!roleRow;
        if (!cancelled) {
          setIsFarmer(hasFarmer || hasSellerRole);
          setLoading(false);
        }
      } catch {
        if (!cancelled) {
          setIsFarmer(false);
          setLoading(false);
        }
      }
    };
    void run();
    return () => {
      cancelled = true;
    };
  }, [user?.id]);

  return { isFarmer, loading };
}
