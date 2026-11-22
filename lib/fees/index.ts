import type { CashOutChannel } from "@/lib/oc-api";

/**
 * The stablecoin route's fee schedule, shared by the closing report and the
 * route cost comparison so both always agree. These are simulated values for
 * the prototype, loosely based on the itemised fees of a published stablecoin
 * pilot (0.5% conversion, about 0.70 network fee, a fixed off-ramp fee per
 * payout). They are placeholders until the route cost research sets them.
 */
export interface FeeSchedule {
  /** EUR to EURC conversion, in basis points of the amount that left. */
  conversionBps: number;
  /** One network fee per batch (per cash-out channel in a run). */
  networkFeeCentsPerBatch: number;
  /** Off-ramp fee charged for every payout, by channel. */
  offRampCentsPerPayout: Record<CashOutChannel, number>;
  /** Spread on the EURC to local-currency rate, in basis points of the amount that left. */
  fxSpreadBps: number;
  /** Simulated rate used to show what landed in local currency. */
  localCurrency: string;
  eurToLocal: number;
}

export const PUBLISHED_FEES: FeeSchedule = {
  conversionBps: 50,
  networkFeeCentsPerBatch: 70,
  offRampCentsPerPayout: { bank_transfer: 40, mobile_money: 25, cash_pickup: 60, voucher: 15 },
  fxSpreadBps: 100,
  localCurrency: "NAD",
  eurToLocal: 20.05,
};
