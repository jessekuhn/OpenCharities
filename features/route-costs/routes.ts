import { PUBLISHED_FEES } from "@/lib/fees";

export type RouteId = "bank" | "remittance" | "mobileMoney" | "stablecoin";

export const ROUTE_IDS: readonly RouteId[] = ["bank", "remittance", "mobileMoney", "stablecoin"];

/**
 * A route's cost, simplified to a fixed part per transfer and a part
 * proportional to the amount (fees plus exchange-rate margin). That is enough
 * to say at which transfer size one route overtakes another.
 */
export interface RouteCost {
  fixedCents: number;
  /** Basis points of the amount: percentage fees plus exchange-rate margin. */
  bps: number;
}

export type RouteTable = Record<RouteId, RouteCost>;

/**
 * Illustrative defaults for the research team to replace. The stablecoin
 * route reuses the closing report's fee schedule so both screens agree.
 * Donor-side card fees are left out: they hit every route the same way.
 */
export function defaultRoutes(payoutsPerBatch = 1): RouteTable {
  const batch = Math.max(1, Math.floor(payoutsPerBatch));
  return {
    bank: { fixedCents: 25_00, bps: 300 },
    remittance: { fixedCents: 5_00, bps: 600 },
    mobileMoney: { fixedCents: 1_50, bps: 400 },
    stablecoin: {
      fixedCents: Math.round(PUBLISHED_FEES.networkFeeCentsPerBatch / batch) + PUBLISHED_FEES.offRampCentsPerPayout.bank_transfer,
      bps: PUBLISHED_FEES.conversionBps + PUBLISHED_FEES.fxSpreadBps,
    },
  };
}

/** The transfer sizes named in the proposal (Objective 3). */
export const STANDARD_AMOUNTS_CENTS = [50_00, 500_00, 5_000_00] as const;
