/**
 * US-02: the fundraiser's pot as a ledger. The balance is never stored; it is
 * always the sum of the movements, so every euro on screen can be traced to a
 * movement with its reference. Amounts are integer euro cents (no floating-point money).
 */
/** "payout" (US-13): money leaving the pot when a run is paid out (simulated); negative amount, reference of the payout. */
/** "donation" (US-15): a donor's gift through the public donate page (simulated payment). */
/** "direct-use" (US-25): money the fundraiser spends itself, from its own account; negative amount, reference USE-0001. */
/** "transfer": money moved between two of the organization's own accounts; amount 0, because the pot stays the same. */
export type MovementKind = "top-up" | "donation" | "payout" | "direct-use" | "transfer";

/** US-25: purpose categories of a direct use. */
export const DIRECT_USE_CATEGORIES = ["relief_supplies", "food", "medical", "shelter", "transport", "education", "other"] as const;
export type DirectUseCategory = (typeof DIRECT_USE_CATEGORIES)[number];

export interface Receipt {
  id: string;
  name: string;
  type: string;
  size: number;
  /** File fingerprint, as for payout documents (US-27). */
  sha256: string;
  uploadedAt: string;
  uploadedByName: string;
}

export interface DirectUse {
  category: DirectUseCategory;
  /** Short purpose note, may be empty. */
  note: string;
  /** Day the money was spent (YYYY-MM-DD); the movement's createdAt is when it was recorded. */
  usedOn: string;
  receipt?: Receipt;
}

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
  /** US-25: details of a direct use. */
  directUse?: DirectUse;
  /** The money account it arrived in or left from (provider id). Older movements have none: they belong to the first account. */
  accountId?: string;
  /** Kind "transfer" only. */
  transfer?: { fromAccountId: string; toAccountId: string; cents: number };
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
const PREFIX = { "top-up": "TOPUP", donation: "DON", "direct-use": "USE", transfer: "TRF" } as const;
export function nextReference(movements: readonly Movement[], kind: keyof typeof PREFIX): string {
  const count = movements.filter((m) => m.kind === kind).length + 1;
  return `${PREFIX[kind]}-${String(count).padStart(4, "0")}`;
}

export type DirectUseProblem = AmountProblem | "category_invalid" | "date_invalid" | "date_in_future" | "note_too_long";

/** US-25: checks the direct-use form. The date may not lie in the future (it records money already spent). */
export function parseDirectUse(
  input: { amount: string; category: string; usedOn: string; note: string },
  today: string,
): { ok: true; cents: number; use: Omit<DirectUse, "receipt"> } | { ok: false; problems: DirectUseProblem[] } {
  const problems: DirectUseProblem[] = [];
  const amount = parseEuroAmount(input.amount);
  if (!amount.ok) problems.push(amount.problem);
  const category = DIRECT_USE_CATEGORIES.find((c) => c === input.category);
  if (!category) problems.push("category_invalid");
  const valid = /^\d{4}-\d{2}-\d{2}$/.test(input.usedOn) && !Number.isNaN(Date.parse(`${input.usedOn}T00:00:00Z`));
  if (!valid) problems.push("date_invalid");
  else if (input.usedOn > today) problems.push("date_in_future");
  const note = input.note.trim().replace(/\s+/g, " ");
  if (note.length > 200) problems.push("note_too_long");
  if (problems.length > 0 || !amount.ok || !category) return { ok: false, problems };
  return { ok: true, cents: amount.cents, use: { category, note, usedOn: input.usedOn } };
}
