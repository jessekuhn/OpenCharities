import type { PayoutRoute } from "./run";

/**
 * US-10 / US-07: simulated fees and exchange rates. Fees are deducted from the
 * payout, so what leaves the pot stays the planned amount; the recipient gets
 * (sent − fees) × rate in their currency. Money is integer minor units; rates
 * are fixed-point with 4 decimals (1 EUR = rate / 10,000 units). Rounding:
 * half up, per line. The rates are fixed example values, not market data.
 */
export type FeeKind = "transfer" | "international_transfer" | "fx_margin" | "network" | "conversion" | "mobile_money" | "offramp";
export interface Fee {
  kind: FeeKind;
  cents: number;
}

export interface Settlement {
  sentCents: number;
  /** US-07: every fee on its own line. */
  fees: Fee[];
  feeCents: number;
  /** 1 EUR = rate / 10,000 units of `currency`. */
  rate: number;
  currency: string;
  /** What landed, in minor units of `currency` (UGX has none, EUR has cents). */
  landedMinor: number;
  /** US-07: day of the simulated rate (YYYY-MM-DD, UTC). */
  rateDate: string;
}

/** SEPA area (EEA, Switzerland, UK and a few more): euro transfers at a flat fee. */
export const SEPA_COUNTRIES = new Set(
  "AT BE BG CH CY CZ DE DK EE ES FI FR GB GR HR HU IE IS IT LI LT LU LV MC MT NL NO PL PT RO SE SI SK SM VA AD".split(" "),
);

/** Local currency of countries outside SEPA; others receive US dollars. */
export const LOCAL_CURRENCY: Record<string, string> = {
  UG: "UGX", KE: "KES", TZ: "TZS", RW: "RWF", ET: "ETB", NG: "NGN", GH: "GHS", ZA: "ZAR", CD: "CDF", SD: "SDG",
  UA: "UAH", MD: "MDL", TR: "TRY", LB: "LBP", JO: "JOD", IN: "INR", BD: "BDT", PK: "PKR", NP: "NPR", PH: "PHP",
  US: "USD", CA: "CAD", BR: "BRL", CO: "COP", MX: "MXN",
};

/** Simulated rates: 1 EUR = value / 10,000 units. Fixed example values, not market data. */
export const SIMULATED_RATES: Record<string, number> = {
  EUR: 10_000, USD: 10_850, USDC: 10_850, UGX: 40_500_000, KES: 1_400_000, TZS: 28_000_000, RWF: 14_800_000,
  ETB: 1_300_000, NGN: 16_500_000, GHS: 165_000, ZAR: 196_000, CDF: 30_000_000, SDG: 6_500_000, UAH: 450_000,
  MDL: 193_000, TRY: 375_000, LBP: 970_000_000, JOD: 7_700, INR: 925_000, BDT: 1_300_000, PKR: 3_020_000,
  NPR: 1_480_000, PHP: 625_000, CAD: 15_000, BRL: 62_000, COP: 45_000_000, MXN: 210_000,
};

/** ISO 4217 minor-unit digits where they are not 2. */
const ZERO_DECIMALS = new Set(["UGX", "RWF", "COP"]);
export function currencyDecimals(currency: string): number {
  return ZERO_DECIMALS.has(currency) ? 0 : 2;
}

export function currencyFor(route: PayoutRoute, country: string): string {
  if (route === "wallet-testnet-simulated") return "USDC";
  // Every route into a SEPA country lands in euros, mobile money included.
  if (route === "sepa-simulated" || SEPA_COUNTRIES.has(country)) return "EUR";
  return LOCAL_CURRENCY[country] ?? "USD";
}

/** Fee terms per route (simulated). */
export const ROUTE_TERMS = {
  sepaTransferCents: 35,
  internationalTransferCents: 450,
  fxMarginBp: 150,
  networkBp: 100,
  networkMinCents: 10,
  // US-26
  conversionBp: 50,
  mobileMoneyBp: 200,
  offrampBp: 100,
} as const;

/** Integer division rounding half up (both operands non-negative). */
function divRound(numerator: number, denominator: number): number {
  return Math.floor((numerator * 2 + denominator) / (denominator * 2));
}

const share = (cents: number, bp: number) => divRound(cents * bp, 10_000);

function feesFor(route: PayoutRoute, sentCents: number): Fee[] {
  if (route === "sepa-simulated") return [{ kind: "transfer", cents: ROUTE_TERMS.sepaTransferCents }];
  // US-26: euros are converted to the stablecoin only now, at pay-out; then sent on the network, then maybe off-ramped.
  const conversion: Fee = { kind: "conversion", cents: share(sentCents, ROUTE_TERMS.conversionBp) };
  const network: Fee = { kind: "network", cents: Math.max(ROUTE_TERMS.networkMinCents, share(sentCents, ROUTE_TERMS.networkBp)) };
  if (route === "wallet-testnet-simulated") return [conversion, network];
  if (route === "stablecoin-offramp-simulated") return [conversion, network, { kind: "offramp", cents: share(sentCents, ROUTE_TERMS.offrampBp) }];
  if (route === "mobile-money-simulated") return [{ kind: "mobile_money", cents: share(sentCents, ROUTE_TERMS.mobileMoneyBp) }];
  return [
    { kind: "international_transfer", cents: ROUTE_TERMS.internationalTransferCents },
    { kind: "fx_margin", cents: divRound(sentCents * ROUTE_TERMS.fxMarginBp, 10_000) },
  ];
}

/** The quote (US-07) and, once paid out, the stored settlement (US-10). */
export function settle(route: PayoutRoute, sentCents: number, country: string, at: Date): Settlement {
  // Fees never exceed what was sent: later fees are cut first.
  let left = sentCents;
  const fees = feesFor(route, sentCents).map((f) => {
    const cents = Math.min(f.cents, left);
    left -= cents;
    return { ...f, cents };
  });
  const feeCents = sentCents - left;
  const currency = currencyFor(route, country);
  const rate = SIMULATED_RATES[currency];
  const scale = 10 ** currencyDecimals(currency);
  return {
    sentCents,
    fees,
    feeCents,
    rate,
    currency,
    landedMinor: divRound(left * rate * scale, 10_000 * 100),
    rateDate: at.toISOString().slice(0, 10),
  };
}

/** Settlements stored before US-07 have one fee and no date. */
export function normalizeSettlement(s: Partial<Settlement> & Pick<Settlement, "sentCents" | "feeCents" | "rate" | "currency" | "landedMinor">, route: PayoutRoute, paidOutAt?: string): Settlement {
  return {
    ...s,
    fees: s.fees ?? [{ kind: route === "wallet-testnet-simulated" ? "network" : "transfer", cents: s.feeCents }],
    rateDate: s.rateDate ?? (paidOutAt ?? "").slice(0, 10),
  };
}

export function formatRate(rate: number): string {
  return (rate / 10_000).toFixed(4);
}

export function formatMinor(minor: number, currency: string): string {
  return (minor / 10 ** currencyDecimals(currency)).toFixed(currencyDecimals(currency));
}
