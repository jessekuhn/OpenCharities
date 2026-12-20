/**
 * US-02: the fundraiser's pot as a ledger. The balance is never stored; it is
 * always the sum of the movements, so every euro on screen can be traced to a
 * movement with its reference. Amounts are integer euro cents (no floating-point money).
 */
/** "payout" (US-13): money leaving the pot when a run is paid out (simulated); negative amount, reference of the payout. */
/** "donation" (US-15): a donor's gift through the public donate page (simulated payment). */
export type MovementKind = "top-up" | "donation" | "payout";

export interface Movement {
  id: string;
  kind: MovementKind;
  /** Signed amount in euro cents: positive adds to the pot. */
  amountCents: number;
  /** Human-readable reference, unique per pot, e.g. TOPUP-0001. */
  reference: string;
  createdAt: string;
  /** Account id of the staff member who made it. */
  createdBy: string;
  /** Always true in this prototype: the money is simulated (US-18). */
  simulated: true;
  /** US-15: the name the donor gave, if any (donations only). */
  donorName?: string;
}

/** Largest single top-up: 1,000,000 euros. */
export const MAX_TOP_UP_CENTS = 100_000_000;

/** Prefilled amount on the top-up form (the US-02 example). */
export const DEFAULT_TOP_UP_EUROS = "10000";

export function balanceCents(movements: readonly Movement[]): number {
  return movements.reduce((sum, m) => sum + m.amountCents, 0);
}

export type AmountProblem = "amount_missing" | "amount_invalid" | "amount_not_positive" | "amount_too_large";

/**
 * Reads an amount typed in euros, US style: "10000", "10,000", "10,000.50", "€10,000".
 * At most two decimals; returns cents or the reason it was refused.
 */
export function parseEuroAmount(input: string): { ok: true; cents: number } | { ok: false; problem: AmountProblem } {
  const cleaned = input.replace(/[€\s]/g, "");
  if (cleaned === "") return { ok: false, problem: "amount_missing" };
  if (cleaned.startsWith("-")) return { ok: false, problem: "amount_not_positive" };
  if (!/^(\d{1,3}(,\d{3})+|\d+)(\.\d{1,2})?$/.test(cleaned)) return { ok: false, problem: "amount_invalid" };
  const [whole, fraction = ""] = cleaned.replace(/,/g, "").split(".");
  const cents = Number(whole) * 100 + Number(fraction.padEnd(2, "0"));
  if (cents <= 0) return { ok: false, problem: "amount_not_positive" };
  if (cents > MAX_TOP_UP_CENTS) return { ok: false, problem: "amount_too_large" };
  return { ok: true, cents };
}

/** Next top-up reference, counting the top-ups already in the pot: TOPUP-0001, TOPUP-0002, ... (payouts carry their own PO- reference). */
export function nextReference(movements: readonly Movement[], kind: "top-up" | "donation"): string {
  const count = movements.filter((m) => m.kind === kind).length + 1;
  return `${kind === "donation" ? "DON" : "TOPUP"}-${String(count).padStart(4, "0")}`;
}
