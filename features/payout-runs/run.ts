import type { Recipient } from "@/features/recipients";
import type { PayoutDocument, PhoneCheck } from "./proofs";
import { SEPA_COUNTRIES, settle, type Settlement } from "./settlement";
import type { Block } from "@/features/restrictions/lists";

/**
 * US-04: a payout run turns a pot and a list of recipients into planned payouts.
 * US-13: a run is paid out (simulated), and each recipient confirms receipt.
 * US-05: a payout to an unverified or restricted recipient is "blocked" with the
 * reasons, holds no money and is never paid; the rest of the run goes ahead.
 * Pure rules; amounts are integer euro cents.
 */
/** "failed" (US-20): the simulated provider rejected the transfer; the money stays in the pot. */
export type PayoutState = "planned" | "blocked" | "failed" | "paid_out" | "confirmed";

/**
 * How the money would travel. All are simulated in this prototype (US-18). "swift-simulated" (US-07):
 * bank transfer outside SEPA, in local currency. US-26: "wallet-testnet-simulated" is the stablecoin
 * route to the recipient's wallet; "stablecoin-offramp-simulated" converts at an off-ramp into local
 * currency, paid to the recipient's bank or mobile money; "mobile-money-simulated" pays the mobile number.
 */
export type PayoutRoute = "sepa-simulated" | "swift-simulated" | "wallet-testnet-simulated" | "mobile-money-simulated" | "stablecoin-offramp-simulated";
export const STABLECOIN_ROUTES: readonly PayoutRoute[] = ["wallet-testnet-simulated", "stablecoin-offramp-simulated"];

export interface Payout {
  id: string;
  /** Unique per fundraiser, e.g. PO-0001. */
  reference: string;
  recipientId: string;
  /** Name at the time of planning, so the run reads the same after edits. */
  recipientName: string;
  amountCents: number;
  route: PayoutRoute;
  /** US-07: recipient's country at planning, for the local currency of the quote. */
  country?: string;
  state: PayoutState;
  /** Set when paid out (simulated), US-13. */
  paidOutAt?: string;
  /** Secret part of the confirmation link sent to the recipient (simulated SMS). */
  confirmToken?: string;
  /** Short code in the same SMS, for recipients who cannot open links. */
  confirmCode?: string;
  /** Set once, when the recipient confirms. */
  confirmedAt?: string;
  /** US-05: why the payout is blocked (state "blocked"); every list and reason. */
  blocks?: Block[];
  /** US-05: when it was blocked (at planning or when the run was paid out). */
  blockedAt?: string;
  /** US-10: fee, rate and amount landed, fixed when paid out (simulated provider). */
  settlement?: Settlement;
  /** US-27: documents that prove arrival (stored in .data/documents). */
  documents?: PayoutDocument[];
  /** US-27: a staff member reached the recipient by phone and checked the arrival. */
  phoneCheck?: PhoneCheck;
  /** US-20: why the simulated provider rejected it (state "failed"), and when. */
  failure?: { code: ProviderFailure; at: string };
  /** US-30: OC policy exceptions that let this payout pass, e.g. ["EXC-0001"]. */
  exceptionIds?: string[];
}

export interface PayoutRun {
  id: string;
  /** Unique per fundraiser, e.g. RUN-0001. */
  reference: string;
  amountEachCents: number;
  createdAt: string;
  createdBy: string;
  payouts: Payout[];
  /** US-27 test mode: days the pay-out date was moved back to show the 14-day flag. */
  simulatedDaysPassed?: number;
}

export function routeFor(recipient: Pick<Recipient, "method"> & Partial<Pick<Recipient, "country">>): PayoutRoute {
  if (recipient.method !== "bank") return "wallet-testnet-simulated";
  return !recipient.country || SEPA_COUNTRIES.has(recipient.country) ? "sepa-simulated" : "swift-simulated";
}

type RouteDetails = Pick<Recipient, "method" | "iban" | "walletAddress" | "mobileMoney"> & Partial<Pick<Recipient, "country">>;

/** US-26: the routes a recipient's details allow; the first is the default (`routeFor`). */
export function availableRoutes(recipient: RouteDetails): PayoutRoute[] {
  const routes: PayoutRoute[] = [];
  if (recipient.method === "bank" && recipient.iban) routes.push(routeFor(recipient));
  if (recipient.method === "wallet" && recipient.walletAddress) routes.push("wallet-testnet-simulated");
  if (recipient.mobileMoney) routes.push("mobile-money-simulated");
  // The off-ramp pays local currency, so only outside SEPA and only to a bank account or mobile number.
  const local = Boolean(recipient.country && !SEPA_COUNTRIES.has(recipient.country));
  if (local && ((recipient.method === "bank" && recipient.iban) || recipient.mobileMoney)) routes.push("stablecoin-offramp-simulated");
  return routes;
}

export type ChooseRouteOutcome = { ok: true; run: PayoutRun } | { ok: false; reason: "not_found" | "not_planned" | "route_not_available" };

/** US-26: changes the route of one planned payout; the route must be one the recipient's details allow. */
export function chooseRoute(run: PayoutRun, payoutId: string, route: string, allowed: readonly PayoutRoute[]): ChooseRouteOutcome {
  const payout = run.payouts.find((p) => p.id === payoutId);
  if (!payout) return { ok: false, reason: "not_found" };
  if (payout.state !== "planned") return { ok: false, reason: "not_planned" };
  const chosen = allowed.find((r) => r === route);
  if (!chosen) return { ok: false, reason: "route_not_available" };
  return { ok: true, run: { ...run, payouts: run.payouts.map((p) => (p.id === payoutId ? { ...p, route: chosen } : p)) } };
}

/**
 * US-20: the simulated provider rejects transfers to test details whose last
 * four digits are 0000 (e.g. IBAN DE32 3704 0044 1234 5600 00), as a real
 * provider would for a closed account. Lets testers produce failed payouts.
 */
export type ProviderFailure = "account_closed" | "wallet_rejected" | "mobile_rejected";
export function simulatedProviderFailure(
  recipient: Pick<Recipient, "method" | "iban" | "walletAddress"> & Partial<Pick<Recipient, "mobileMoney">>,
  route?: PayoutRoute,
): ProviderFailure | null {
  // US-26: mobile money (and the off-ramp paying a mobile number when there is no bank account) checks the number.
  const toMobile = route === "mobile-money-simulated" || (route === "stablecoin-offramp-simulated" && recipient.method !== "bank");
  if (toMobile) return recipient.mobileMoney?.endsWith("0000") ? "mobile_rejected" : null;
  if (recipient.method === "bank") return recipient.iban?.endsWith("0000") ? "account_closed" : null;
  return recipient.walletAddress?.toLowerCase().endsWith("0000") ? "wallet_rejected" : null;
}

/** What the run pays: blocked and failed payouts hold no money. */
export function runTotalCents(run: Pick<PayoutRun, "payouts">): number {
  return run.payouts.filter((p) => p.state !== "blocked" && p.state !== "failed").reduce((sum, p) => sum + p.amountCents, 0);
}

/** Money held for payouts that are planned but not paid out yet. */
export function reservedCents(runs: readonly PayoutRun[]): number {
  return runs.flatMap((r) => r.payouts).filter((p) => p.state === "planned").reduce((sum, p) => sum + p.amountCents, 0);
}

function sequence(prefix: string, n: number): string {
  return `${prefix}-${String(n).padStart(4, "0")}`;
}

export type RunRefusal =
  | { reason: "no_recipients" }
  | { reason: "amount_not_positive" }
  | { reason: "all_blocked" }
  | { reason: "above_available"; neededCents: number; availableCents: number; balanceCents: number; reservedCents: number };

export interface PlanInput {
  recipients: readonly Recipient[];
  amountEachCents: number;
  balanceCents: number;
  existingRuns: readonly PayoutRun[];
  /** US-05: why each recipient must not be paid; empty or missing means the payout may go ahead. */
  blocksFor?: (recipient: Recipient) => Block[];
  /** US-30: exception IDs that let a recipient pass an OC policy entry. */
  marksFor?: (recipient: Recipient) => string[];
}

/**
 * Plans the run, or explains why not. The run may use only what is available:
 * the pot balance minus what earlier runs already reserved.
 */
export function planRun(
  input: PlanInput,
  ids: { runId: string; payoutId: () => string },
  createdBy: string,
  at: Date,
): { ok: true; run: PayoutRun } | { ok: false; refusal: RunRefusal } {
  const { recipients, amountEachCents, balanceCents, existingRuns } = input;
  if (recipients.length === 0) return { ok: false, refusal: { reason: "no_recipients" } };
  if (!Number.isInteger(amountEachCents) || amountEachCents <= 0) return { ok: false, refusal: { reason: "amount_not_positive" } };
  const blocks = new Map(recipients.map((r) => [r.id, input.blocksFor?.(r) ?? []]));
  const allowed = recipients.filter((r) => blocks.get(r.id)!.length === 0);
  if (allowed.length === 0) return { ok: false, refusal: { reason: "all_blocked" } };

  const reserved = reservedCents(existingRuns);
  const available = balanceCents - reserved;
  const needed = amountEachCents * allowed.length;
  if (needed > available) {
    return {
      ok: false,
      refusal: { reason: "above_available", neededCents: needed, availableCents: Math.max(available, 0), balanceCents, reservedCents: reserved },
    };
  }

  const payoutsSoFar = existingRuns.reduce((n, r) => n + r.payouts.length, 0);
  return {
    ok: true,
    run: {
      id: ids.runId,
      reference: sequence("RUN", existingRuns.length + 1),
      amountEachCents,
      createdAt: at.toISOString(),
      createdBy,
      payouts: recipients.map((r, i): Payout => {
        const payout: Payout = {
          id: ids.payoutId(),
          reference: sequence("PO", payoutsSoFar + i + 1),
          recipientId: r.id,
          recipientName: r.name,
          amountCents: amountEachCents,
          route: routeFor(r),
          country: r.country,
          state: "planned",
        };
        const reasons = blocks.get(r.id)!;
        if (reasons.length > 0) return { ...payout, state: "blocked", blocks: reasons, blockedAt: at.toISOString() };
        const marks = input.marksFor?.(r) ?? [];
        return marks.length > 0 ? { ...payout, exceptionIds: marks } : payout;
      }),
    },
  };
}

export interface ConfirmationSecret {
  token: string;
  code: string;
}

/**
 * US-13: pays out every planned payout of the run (simulated) and gives each one
 * its confirmation link and code. Payouts already paid out are left as they are.
 * US-05: lists are checked again at this moment; a planned payout whose recipient
 * is now unverified or restricted is blocked instead of paid.
 */
export function payOutRun(
  run: PayoutRun,
  secrets: ReadonlyMap<string, ConfirmationSecret>,
  at: Date,
  blocksNow: ReadonlyMap<string, Block[]> = new Map(),
  failsNow: ReadonlyMap<string, ProviderFailure> = new Map(),
): { run: PayoutRun; paid: Payout[]; blocked: Payout[]; failed: Payout[] } {
  const paid: Payout[] = [];
  const blocked: Payout[] = [];
  const failed: Payout[] = [];
  const payouts = run.payouts.map((p) => {
    const reasons = blocksNow.get(p.id) ?? [];
    if (p.state === "planned" && reasons.length > 0) {
      const next: Payout = { ...p, state: "blocked", blocks: reasons, blockedAt: at.toISOString() };
      blocked.push(next);
      return next;
    }
    const failure = failsNow.get(p.id);
    if (p.state === "planned" && failure) {
      const next: Payout = { ...p, state: "failed", failure: { code: failure, at: at.toISOString() } };
      failed.push(next);
      return next;
    }
    const secret = secrets.get(p.id);
    if (p.state !== "planned" || !secret) return p;
    const next: Payout = {
      ...p,
      state: "paid_out",
      paidOutAt: at.toISOString(),
      confirmToken: secret.token,
      confirmCode: secret.code,
      // US-07: the quote shown before pay-out becomes the stored settlement.
      settlement: settle(p.route, p.amountCents, p.country ?? "", at),
    };
    paid.push(next);
    return next;
  });
  return { run: { ...run, payouts }, paid, blocked, failed };
}

export type ConfirmOutcome =
  | { ok: true; payout: Payout }
  | { ok: false; reason: "already_confirmed"; payout: Payout }
  | { ok: false; reason: "not_paid_out" };

/** US-13: the recipient's one step. A second confirmation is refused and names the first. */
export function confirmPayout(payout: Payout, at: Date): ConfirmOutcome {
  if (payout.state === "confirmed") return { ok: false, reason: "already_confirmed", payout };
  if (payout.state !== "paid_out") return { ok: false, reason: "not_paid_out" };
  return { ok: true, payout: { ...payout, state: "confirmed", confirmedAt: at.toISOString() } };
}

/** Letters and digits that cannot be mixed up when read from a phone (no 0/O, 1/I/L). */
export const CODE_ALPHABET = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";
export const CODE_LENGTH = 6;

/** Normalizes what a recipient typed: "k7m-4q2" and "K7M 4Q2" both become "K7M4Q2". */
export function normalizeCode(input: string): string {
  return input.toUpperCase().replace(/[^A-Z0-9]/g, "");
}

/** Shows a code in two halves, easier to read and type: K7M-4Q2. */
export function formatCode(code: string): string {
  return `${code.slice(0, 3)}-${code.slice(3)}`;
}
