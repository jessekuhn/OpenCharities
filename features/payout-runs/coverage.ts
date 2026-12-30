import { OFFRAMP_COUNTRIES } from "@/features/payment-settings/providers";
import type { ComparedRoute } from "@/features/route-comparison/compare";

/**
 * Countries each route reaches (simulated tariff sheet). One list for the route comparison
 * and for the routes a payout may take, so the two never disagree. The bank route reaches
 * every country in the comparison.
 */
export const COVERAGE: Record<Exclude<ComparedRoute, "bank">, readonly string[]> = {
  mto: ["UG", "KE", "NG", "PH", "UA", "IN", "MX", "CO"],
  mobile_money: ["UG", "KE", "TZ", "RW", "GH", "NG", "BD", "PK", "PH"],
  // Every country at least one off-ramp provider serves.
  stablecoin: OFFRAMP_COUNTRIES,
};
