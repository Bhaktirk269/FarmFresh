import { useEffect } from "react";
import { useNavigate, useLocation } from "react-router-dom";
import type { User } from "@supabase/supabase-js";
import { supabase } from "@/integrations/supabase/client";
import { navigateToFarmerDashboard } from "@/lib/farmerDashboardNavigation";

/**
 * After Supabase auth resolves, send the user to the right dashboard or onboarding.
 * `isFarmerPortal` must match the page they signed in from (`/farmer-sign-in` vs shopper `/login`).
 */
export function useLoginRedirect(user: User | null | undefined, isFarmerPortal: boolean) {
  const navigate = useNavigate();
  const location = useLocation();

  useEffect(() => {
    const checkRoleAndRedirect = async () => {
      if (!user) return;

      const fromState = location.state as
        | { from?: string; fromSell?: boolean; businessDetails?: unknown; forceNewFarmer?: boolean }
        | null;
      const cameFromFarmerRegister = fromState?.from === "/farmer-register" || fromState?.fromSell;

      let isAlreadyFarmer = false;
      try {
        const { data: farmerRow, error: farmerError } = await supabase
          .from("farmers")
          .select("id")
          .eq("user_id", user.id)
          .maybeSingle();
        if (!farmerError) isAlreadyFarmer = !!farmerRow;
      } catch {
        // If fetch fails (e.g. network), assume not farmer so user can still be redirected
      }

      if (fromState?.from === "/farmer-dashboard") {
        navigateToFarmerDashboard(navigate, undefined, { replace: true });
        return;
      }

      if (cameFromFarmerRegister) {
        if (isAlreadyFarmer) {
          navigateToFarmerDashboard(navigate, undefined, { replace: true });
        } else {
          navigate("/farmer-register", { state: location.state, replace: true });
        }
        return;
      }

      if (fromState?.from === "/sell") {
        if (isAlreadyFarmer && fromState?.forceNewFarmer) {
          navigate("/sell", { state: location.state, replace: true });
        } else if (isAlreadyFarmer) {
          navigateToFarmerDashboard(navigate, undefined, { replace: true });
        } else {
          navigate("/sell", { state: location.state, replace: true });
        }
        return;
      }

      if (isAlreadyFarmer) {
        navigateToFarmerDashboard(navigate, undefined, { replace: true });
      } else if (isFarmerPortal) {
        navigate("/sell", { replace: true });
      } else {
        navigate("/consumer-dashboard", { replace: true });
      }
    };

    checkRoleAndRedirect();
  }, [user, navigate, location.state, isFarmerPortal]);
}
