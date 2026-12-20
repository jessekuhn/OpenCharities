import type { PayoutRoute } from "./run";

/**
 * US-10: simulated fees and exchange rates per route. Fees are deducted from
 * the payout, so what leaves the pot stays the planned amount; the recipient
 * gets (sent − fee) × rate. All money is integer minor units (cents); rates are
 * fixed-point with 4 decimals (10_850 = 1.0850). Rounding: half up, per line.
 */
export interface Settlement {
  sentCents: number;
  feeCents: number;
  /** Rate × 10,000, e.g. 10_850 for 1.0850. */
  rate: number;
  currency: "EUR" | "USDC";
  /** What landed, in minor units of `currency` (cents). */
  landedMinor: number;
}

export const ROUTE_TERMS: Record<PayoutRoute, { flatFeeCents: number; percentBp: number; minFeeCents: number; rate: number; currency: Settlement["currency"] }> = {
  "sepa-simulated": { flatFeeCents: 35, percentBp: 0, minFeeCents: 0, rate: 10_000, currency: "EUR" },
  "wallet-testnet-simulated": { flatFeeCents: 0, percentBp: 100, minFeeCents: 10, rate: 10_850, currency: "USDC" },
};

/** Integer division rounding half up (both operands non-negative). */
function divRound(numerator: number, denominator: number): number {
  return Math.floor((numerator * 2 + denominator) / (denominator * 2));
}

export function settle(route: PayoutRoute, sentCents: number): Settlement {
  const terms = ROUTE_TERMS[route];
  const fee = Math.min(sentCents, Math.max(terms.minFeeCents, terms.flatFeeCents + divRound(sentCents * terms.percentBp, 10_000)));
  return { sentCents, feeCents: fee, rate: terms.rate, currency: terms.currency, landedMinor: divRound((sentCents - fee) * terms.rate, 10_000) };
}

export function formatRate(rate: number): string {
  return (rate / 10_000).toFixed(4);
}
