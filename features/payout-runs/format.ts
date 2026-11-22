import type { PayoutState } from "@/features/payout-adapter";

export function money(cents: number, locale: string): string {
  return new Intl.NumberFormat(locale, { style: "currency", currency: "EUR" }).format(cents / 100);
}

export function day(date: string, locale: string): string {
  return new Intl.DateTimeFormat(locale, { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" }).format(
    new Date(`${date}T00:00:00Z`),
  );
}

export function timestamp(iso: string, locale: string, timeZone: string): string {
  return new Intl.DateTimeFormat(locale, { dateStyle: "medium", timeStyle: "short", timeZone }).format(new Date(iso));
}

export const STATE_TONE: Record<PayoutState, "neutral" | "success" | "warning" | "risk" | "info"> = {
  planned: "info",
  sent: "info",
  delivered: "warning",
  confirmed: "success",
  failed: "risk",
  cancelled: "neutral",
};
