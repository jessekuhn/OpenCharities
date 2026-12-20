import { currencyDecimals } from "./settlement";

export type MoneyOptions = { style?: "currency"; currency?: string; minimumFractionDigits: number; maximumFractionDigits: number };
type NumberFormat = (value: number, options: MoneyOptions) => string;

/** US-07: formats minor units in any currency; USDC is not ISO 4217, so it is written out. */
export function moneyIn(format: NumberFormat, minor: number, currency: string): string {
  const digits = currencyDecimals(currency);
  const value = minor / 10 ** digits;
  if (currency === "USDC") return `${format(value, { minimumFractionDigits: 2, maximumFractionDigits: 2 })} USDC`;
  return format(value, { style: "currency", currency, minimumFractionDigits: digits, maximumFractionDigits: digits });
}
