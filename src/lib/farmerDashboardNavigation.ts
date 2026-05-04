import type { NavigateFunction } from "react-router-dom";

/** Pass on every navigation to /farmer-dashboard after profile/product changes so the page refetches DB. */
export type FarmerDashboardLocationState = { farmerDashRefresh?: number };

/** Dispatched after Personal details (step 1) saves so Navbar can show updated `farmers.full_name`. */
export const FARMER_PROFILE_SAVED_EVENT = "farmfresh:farmer-profile-saved";

export function notifyFarmerProfileSaved() {
  window.dispatchEvent(new Event(FARMER_PROFILE_SAVED_EVENT));
}

export function navigateToFarmerDashboard(
  navigate: NavigateFunction,
  extraState?: Record<string, unknown>,
  navOptions?: { replace?: boolean }
) {
  navigate("/farmer-dashboard", {
    replace: navOptions?.replace,
    // `farmerDashRefresh` last so it always wins over any stale value in extraState
    state: { ...(extraState || {}), farmerDashRefresh: Date.now() },
  });
}
