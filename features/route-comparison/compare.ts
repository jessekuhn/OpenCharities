import type { PayoutRoute } from "@/features/payout-runs/run";
import { LOCAL_CURRENCY, settle, SIMULATED_RATES, currencyDecimals } from "@/features/payout-runs/settlement";

/**
 * US-12: compares the total cost and typical speed of bank, money transfer
 * operator (MTO), mobile money and stablecoin for one corridor and amount.
 * Fees of the routes the app pays through come from the same terms as the
 * quotes (US-07, US-26); the MTO figures and the coverage come from a fixed,
 * dated, simulated tariff sheet. A route without data for the corridor shows
 * "no data". Pure; amounts in euro cents.
 */
export const COMPARED_ROUTES = ["bank", "mto", "mobile_money", "stablecoin"] as const;
export type ComparedRoute = (typeof COMPARED_ROUTES)[number];

/** Where a figure comes from: the tariff sheet (fees, coverage, speed) or the rate sheet (FX spread). */
export type FigureSource = "tariff_sheet" | "rate_sheet";
export const TARIFF_SHEET_DATE = "2026-12-01";

export interface Figure {
  cents: number;
  source: FigureSource;
  /** YYYY-MM-DD the source is from. */
  asOf: string;
}

export type Speed = "days_2_5" | "same_day" | "minutes" | "within_hour";

export type RouteComparison =
  | {
      route: ComparedRoute;
      data: true;
      onRamp: Figure;
      networkFee: Figure;
      offRamp: Figure;
      fxSpread: Figure;
      totalCents: number;
      /** What the recipient gets, in minor units of `currency`. */
      landedMinor: number;
      currency: string;
      speed: Speed;
      /** The app can pay through this route (MTO is shown for comparison only). */
      payable: boolean;
      /** The app route used for the figures, when payable. */
      appRoute?: PayoutRoute;
      cheapest: boolean;
    }
  | { route: ComparedRoute; data: false };

/** Corridors: every country with a local currency other than the euro. */
export const CORRIDORS: readonly string[] = Object.keys(LOCAL_CURRENCY).filter((c) => LOCAL_CURRENCY[c] !== "EUR");

/** Simulated tariff sheet: which routes have verified data for which corridor. Bank covers every corridor. */
export const COVERAGE: Record<Exclude<ComparedRoute, "bank">, readonly string[]> = {
  mto: ["UG", "KE", "NG", "PH", "UA", "IN", "MX", "CO"],
  mobile_money: ["UG", "KE", "TZ", "RW", "GH", "NG", "BD", "PK", "PH"],
  stablecoin: ["UG", "KE", "NG", "GH", "UA", "PH", "CO", "BR"],
};

/** Simulated MTO tariff: flat fee plus an FX spread. */
export const MTO_TERMS = { flatCents: 399, fxSpreadBp: 250 } as const;

const SPEED: Record<ComparedRoute, Speed> = { bank: "days_2_5", mto: "same_day", mobile_money: "minutes", stablecoin: "within_hour" };
const APP_ROUTE: Partial<Record<ComparedRoute, PayoutRoute>> = { bank: "swift-simulated", mobile_money: "mobile-money-simulated", stablecoin: "stablecoin-offramp-simulated" };

const round = (n: number, d: number) => Math.floor((n * 2 + d) / (d * 2));

export function hasData(route: ComparedRoute, country: string): boolean {
  if (!CORRIDORS.includes(country)) return false;
  return route === "bank" || COVERAGE[route].includes(country);
}

export function compareRoutes(country: string, amountCents: number, at: Date): RouteComparison[] {
  const rateDate = at.toISOString().slice(0, 10);
  const sheet = (cents: number): Figure => ({ cents, source: "tariff_sheet", asOf: TARIFF_SHEET_DATE });
  const rates = (cents: number): Figure => ({ cents, source: "rate_sheet", asOf: rateDate });
  const currency = LOCAL_CURRENCY[country] ?? "USD";
  const landed = (left: number) => round(Math.max(0, left) * SIMULATED_RATES[currency] * 10 ** currencyDecimals(currency), 10_000 * 100);

  const rows = COMPARED_ROUTES.map((route): RouteComparison => {
    if (!hasData(route, country)) return { route, data: false };
    let figures: { onRamp: number; networkFee: number; offRamp: number; fxSpread: number };
    const appRoute = APP_ROUTE[route];
    if (appRoute) {
      const s = settle(appRoute, amountCents, country, at);
      const fee = (...kinds: string[]) => s.fees.filter((f) => kinds.includes(f.kind)).reduce((sum, f) => sum + f.cents, 0);
      figures = { onRamp: fee("conversion"), networkFee: fee("international_transfer", "network", "mobile_money"), offRamp: fee("offramp"), fxSpread: fee("fx_margin") };
    } else {
      const flat = Math.min(MTO_TERMS.flatCents, amountCents);
      figures = { onRamp: 0, networkFee: flat, offRamp: 0, fxSpread: Math.min(round(amountCents * MTO_TERMS.fxSpreadBp, 10_000), amountCents - flat) };
    }
    const total = figures.onRamp + figures.networkFee + figures.offRamp + figures.fxSpread;
    return {
      route,
      data: true,
      onRamp: sheet(figures.onRamp),
      networkFee: sheet(figures.networkFee),
      offRamp: sheet(figures.offRamp),
      fxSpread: rates(figures.fxSpread),
      totalCents: total,
      landedMinor: landed(amountCents - total),
      currency,
      speed: SPEED[route],
      payable: Boolean(appRoute),
      ...(appRoute ? { appRoute } : {}),
      cheapest: false,
    };
  });
  const min = Math.min(...rows.flatMap((r) => (r.data ? [r.totalCents] : [])));
  return rows
    .map((r) => (r.data && r.totalCents === min ? { ...r, cheapest: true } : r))
    .sort((a, b) => (a.data ? (b.data ? a.totalCents - b.totalCents : -1) : b.data ? 1 : 0));
}
