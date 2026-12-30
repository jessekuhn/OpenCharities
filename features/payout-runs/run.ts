import type { Destination } from "@/features/payment-settings/providers";
import type { Recipient } from "@/features/recipients";
import type { PayoutDocument, PhoneCheck } from "./proofs";
import type { RoutePlan } from "./route-plan";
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
/**
 * "stuck" (US-09): the simulated provider accepted the transfer but never completed it; the money
 * is held in the pot (reserved), not lost, until the payout is retried or moved to another route.
 */
export type PayoutState = "planned" | "blocked" | "failed" | "stuck" | "paid_out" | "confirmed";

/** US-09: an earlier attempt that failed or got stuck, kept when the payout was retried or moved. */
export interface PayoutAttempt {
  route: PayoutRoute;
  outcome: "failed" | "stuck";
  /** The provider's reason, for a failed attempt. */
  code?: ProviderFailure;
  at: string;
  retriedAt: string;
  retriedBy: string;
  retriedByName: string;
  /** The route of the retry (the same route for a plain retry). */
  newRoute: PayoutRoute;
}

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
  /** The money account staff chose to pay from; missing means automatic. The account it really left is on the pot movement. */
  accountId?: string;
  /** Stablecoin routes: the organization's wallet provider, and for the off-ramp route who pays out and where. */
  walletId?: string;
  offrampId?: string;
  destination?: Destination;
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
  /** US-09: when the simulated provider accepted the transfer that then got stuck (state "stuck"). */
  stuckAt?: string;
  /** US-09: earlier failed or stuck attempts, oldest first. The reference never changes. */
  attempts?: PayoutAttempt[];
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
  /** US-11: the payouts proposed for phone checks, drawn at random once and stored. */
  sample?: { payoutIds: string[]; drawnAt: string; drawnByName: string };
}

export function routeFor(recipient: Pick<Recipient, "method"> & Partial<Pick<Recipient, "country">>): PayoutRoute {
  if (recipient.method === "wallet") return "wallet-testnet-simulated";
  if (recipient.method === "mobile") return "mobile-money-simulated";
  return !recipient.country || SEPA_COUNTRIES.has(recipient.country) ? "sepa-simulated" : "swift-simulated";
}

/** The route fields of a payout, taken from a plan; fields the plan does not have are removed. */
function withPlan(payout: Payout, plan: RoutePlan): Payout {
  const { accountId: _a, walletId: _w, offrampId: _o, destination: _d, ...rest } = payout;
  return { ...rest, ...plan };
}

const samePlan = (a: RoutePlan, b: RoutePlan) => a.route === b.route && a.accountId === b.accountId && a.walletId === b.walletId && a.offrampId === b.offrampId && a.destination === b.destination;

/**
 * US-26: saves the routes of several planned payouts at once. A null plan (the route does not work
 * for the recipient) or a payout that is no longer planned is left as it was and counted as refused.
 */
export function choosePlans(run: PayoutRun, plans: ReadonlyMap<string, RoutePlan | null>): { run: PayoutRun; changed: number; refused: number } {
  let changed = 0;
  let refused = 0;
  const payouts = run.payouts.map((p) => {
    if (!plans.has(p.id)) return p;
    const plan = plans.get(p.id) ?? null;
    if (p.state !== "planned" || !plan) {
      refused++;
      return p;
    }
    if (samePlan(p, plan)) return p;
    changed++;
    return withPlan(p, plan);
  });
  const known = new Set(run.payouts.map((p) => p.id));
  refused += [...plans.keys()].filter((id) => !known.has(id)).length;
  return { run: { ...run, payouts }, changed, refused };
}

/**
 * US-20: the simulated provider rejects transfers to test details whose last
 * four digits are 0000 (e.g. IBAN DE32 3704 0044 1234 5600 00), as a real
 * provider would for a closed account. Lets testers produce failed payouts.
 */
export type ProviderFailure = "account_closed" | "wallet_rejected" | "mobile_rejected";
type ProviderDetails = Pick<Recipient, "method" | "iban" | "walletAddress"> & Partial<Pick<Recipient, "mobileMoney">>;

/** The detail the provider pays to on this route, and the failure it would report for it. */
function providerTarget(recipient: ProviderDetails, route?: PayoutRoute, destination?: Destination): { detail: string; failure: ProviderFailure } {
  // US-26: mobile money (and the off-ramp paying a mobile number when there is no bank account) checks the number.
  const used = route ?? routeFor(recipient);
  if (destination === "cash") return { detail: "", failure: "mobile_rejected" }; // cash pickup has no account to reject
  const toMobile = used === "mobile-money-simulated" || (used === "stablecoin-offramp-simulated" && (destination ? destination === "mobile" : !recipient.iban));
  if (toMobile) return { detail: recipient.mobileMoney ?? "", failure: "mobile_rejected" };
  if (used !== "wallet-testnet-simulated") return { detail: recipient.iban ?? "", failure: "account_closed" };
  return { detail: (recipient.walletAddress ?? "").toLowerCase(), failure: "wallet_rejected" };
}

export function simulatedProviderFailure(recipient: ProviderDetails, route?: PayoutRoute, destination?: Destination): ProviderFailure | null {
  const target = providerTarget(recipient, route, destination);
  return target.detail.endsWith("0000") ? target.failure : null;
}

/** US-09: test details ending in 9999 make the simulated provider accept the transfer but never complete it. */
export function simulatedProviderStuck(recipient: ProviderDetails, route?: PayoutRoute, destination?: Destination): boolean {
  return providerTarget(recipient, route, destination).detail.endsWith("9999");
}

/** US-09: what the simulated provider does with a transfer it is given. */
export type ProviderOutcome = ProviderFailure | "stuck";
export function simulatedProviderOutcome(recipient: ProviderDetails, route?: PayoutRoute, destination?: Destination): ProviderOutcome | null {
  return simulatedProviderFailure(recipient, route, destination) ?? (simulatedProviderStuck(recipient, route, destination) ? "stuck" : null);
}

/** US-09: whole days a stuck payout has waited at the provider (test mode may move the clock, US-27). */
export function stuckDays(p: Pick<Payout, "stuckAt">, now: Date, simulatedDaysPassed = 0): number {
  if (!p.stuckAt) return 0;
  return Math.max(0, Math.floor((now.getTime() - new Date(p.stuckAt).getTime()) / 86_400_000)) + simulatedDaysPassed;
}

export type RetryOutcome = { ok: true; run: PayoutRun; payout: Payout } | { ok: false; reason: "not_found" | "not_retryable" | "route_not_available" };

/**
 * US-09: a failed or stuck payout goes back to "planned", on the same route (retry) or another
 * route its recipient's details allow (switch). Same id and reference; the attempt is kept.
 * It is paid with the run's next pay-out, which checks lists, provider and balance again.
 */
export function retryPayout(
  run: PayoutRun,
  payoutId: string,
  /** null: the chosen route does not work for the recipient. */
  plan: RoutePlan | null,
  by: { id: string; name: string },
  at: Date,
): RetryOutcome {
  const payout = run.payouts.find((p) => p.id === payoutId);
  if (!payout) return { ok: false, reason: "not_found" };
  if (payout.state !== "failed" && payout.state !== "stuck") return { ok: false, reason: "not_retryable" };
  if (!plan) return { ok: false, reason: "route_not_available" };
  const attempt: PayoutAttempt = {
    route: payout.route,
    outcome: payout.state,
    ...(payout.failure ? { code: payout.failure.code } : {}),
    at: payout.failure?.at ?? payout.stuckAt ?? at.toISOString(),
    retriedAt: at.toISOString(),
    retriedBy: by.id,
    retriedByName: by.name,
    newRoute: plan.route,
  };
  const { failure: _failure, stuckAt: _stuckAt, ...rest } = payout;
  const next: Payout = { ...withPlan(rest as Payout, { ...(payout.accountId ? { accountId: payout.accountId } : {}), ...plan }), state: "planned", attempts: [...(payout.attempts ?? []), attempt] };
  return { ok: true, run: { ...run, payouts: run.payouts.map((p) => (p.id === payoutId ? next : p)) }, payout: next };
}

/** What the run pays: blocked and failed payouts hold no money. */
export function runTotalCents(run: Pick<PayoutRun, "payouts">): number {
  return run.payouts.filter((p) => p.state !== "blocked" && p.state !== "failed").reduce((sum, p) => sum + p.amountCents, 0);
}

export type RunStatus = { kind: "planned" } | { kind: "sent"; confirmed: number; count: number } | { kind: "none_sent"; state: "failed" | "stuck" | "blocked" };

/** One status for the runs list and the run page. Only payouts that were sent count toward "x of y confirmed". */
export function runStatus(run: Pick<PayoutRun, "payouts">): RunStatus {
  const has = (state: PayoutState) => run.payouts.some((p) => p.state === state);
  if (has("planned")) return { kind: "planned" };
  const confirmed = run.payouts.filter((p) => p.state === "confirmed").length;
  const count = confirmed + run.payouts.filter((p) => p.state === "paid_out").length;
  if (count > 0) return { kind: "sent", confirmed, count };
  return { kind: "none_sent", state: has("stuck") ? "stuck" : has("failed") ? "failed" : "blocked" };
}

/** Money held for payouts that are planned but not paid out yet, or stuck at the provider (US-09). */
export function reservedCents(runs: readonly PayoutRun[]): number {
  return runs.flatMap((r) => r.payouts).filter((p) => p.state === "planned" || p.state === "stuck").reduce((sum, p) => sum + p.amountCents, 0);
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
  /** The route each payout starts with; without it, the recipient's default way to be paid. */
  planFor?: (recipient: Recipient) => RoutePlan;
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
          ...(input.planFor?.(r) ?? { route: routeFor(r) }),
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
  failsNow: ReadonlyMap<string, ProviderOutcome> = new Map(),
): { run: PayoutRun; paid: Payout[]; blocked: Payout[]; failed: Payout[]; stuck: Payout[] } {
  const paid: Payout[] = [];
  const blocked: Payout[] = [];
  const failed: Payout[] = [];
  const stuck: Payout[] = [];
  const payouts = run.payouts.map((p) => {
    const reasons = blocksNow.get(p.id) ?? [];
    if (p.state === "planned" && reasons.length > 0) {
      const next: Payout = { ...p, state: "blocked", blocks: reasons, blockedAt: at.toISOString() };
      blocked.push(next);
      return next;
    }
    const failure = failsNow.get(p.id);
    if (p.state === "planned" && failure === "stuck") {
      const next: Payout = { ...p, state: "stuck", stuckAt: at.toISOString() };
      stuck.push(next);
      return next;
    }
    if (p.state === "planned" && failure && failure !== "stuck") {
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
  return { run: { ...run, payouts }, paid, blocked, failed, stuck };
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
