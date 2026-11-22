import type { PayoutState } from "@/features/payout-adapter";
import type { CashOutChannel, KybStatus, Ngo, Recipient } from "@/lib/oc-api";
import type { PlannerRules } from "./rules";
import { localNow, schedule, type DeferralReason } from "./schedule";

/** What a user submits on the planning screen. Amount stays a string until validated. */
export interface PlanRequest {
  ngoId: string;
  recipientIds: string[];
  amountPerRecipient: string;
  /** Set when the user has confirmed a run above the confirmation threshold. */
  confirmedLargeRun?: boolean;
}

export interface PlannedPayout {
  /** Unique reference shown on screen and handed to the payout adapter. */
  reference: string;
  recipientId: string;
  cashOutChannel: CashOutChannel;
  amountCents: number;
  scheduledDate: string;
  deferredBy: DeferralReason | null;
  state: PayoutState;
}

export interface ChannelGroup {
  cashOutChannel: CashOutChannel;
  totalCents: number;
  payouts: PlannedPayout[];
}

export interface PayoutPlan {
  id: string;
  ngoId: string;
  ngoName: string;
  createdAt: string;
  potBalanceCents: number;
  totalCents: number;
  remainingCents: number;
  groups: ChannelGroup[];
  /** Distinct scheduled dates, ascending. */
  days: string[];
  deferredCount: number;
}

/** Why a request was refused. The planning screen turns each code into a plain-language message. */
export type PlanError =
  | { code: "ngo_unknown"; ngoId: string }
  | { code: "kyb_not_approved"; ngoId: string; kybStatus: KybStatus }
  | { code: "no_recipients" }
  | { code: "too_many_recipients"; max: number }
  | { code: "recipient_duplicate"; recipientIds: string[] }
  | { code: "recipient_unknown"; recipientIds: string[] }
  | { code: "amount_invalid" }
  | { code: "amount_over_max"; maxCents: number }
  | { code: "amount_over_cap"; capCents: number }
  | { code: "insufficient_funds"; balanceCents: number; neededCents: number }
  | { code: "confirmation_required"; totalCents: number; thresholdCents: number }
  | { code: "beyond_horizon"; horizonDays: number };

export type PlanResult = { ok: true; plan: PayoutPlan } | { ok: false; error: PlanError };

/** Which form field a refusal belongs to, so the screen can show it next to that field. */
export function errorField(error: PlanError): "ngo" | "recipients" | "amount" | null {
  switch (error.code) {
    case "ngo_unknown":
    case "kyb_not_approved":
      return "ngo";
    case "no_recipients":
    case "too_many_recipients":
    case "recipient_duplicate":
    case "recipient_unknown":
      return "recipients";
    case "amount_invalid":
    case "amount_over_max":
    case "amount_over_cap":
      return "amount";
    case "insufficient_funds":
    case "confirmation_required":
    case "beyond_horizon":
      return null;
  }
}

export interface PlanContext {
  ngo: Ngo | undefined;
  recipients: Recipient[];
  potBalanceCents: number;
  now: Date;
  rules: PlannerRules;
  /** Source of randomness for the run id; replaced in tests. */
  newId?: () => string;
}

/** Splits a free-text list ("REC-001, rec-002 REC-003") into normalised ids. */
export function parseRecipientIds(raw: string): string[] {
  return raw
    .split(/[\s,;]+/)
    .map((s) => s.trim().toUpperCase())
    .filter(Boolean);
}

/** "50", "50.5", "50,50" become cents; anything else, zero or negative is null. */
export function parseAmountCents(raw: string): number | null {
  const normalised = raw.trim().replace(",", ".");
  if (!/^\d+(\.\d{1,2})?$/.test(normalised)) return null;
  const [whole, fraction = ""] = normalised.split(".");
  const cents = Number(whole) * 100 + Number(fraction.padEnd(2, "0"));
  return cents > 0 ? cents : null;
}

function duplicates(ids: string[]): string[] {
  const seen = new Set<string>();
  const dupes = new Set<string>();
  for (const id of ids) (seen.has(id) ? dupes : seen).add(id);
  return [...dupes];
}

/**
 * Turns one funded pot and a recipient list into a plan grouped by cash-out
 * channel, or refuses with the first rule the request breaks. Nothing is
 * stored and no money moves: every payout starts in state "planned".
 */
export function buildPlan(request: PlanRequest, ctx: PlanContext): PlanResult {
  const { ngo, rules } = ctx;
  if (!ngo) return { ok: false, error: { code: "ngo_unknown", ngoId: request.ngoId } };
  if (ngo.kybStatus !== "approved") {
    return { ok: false, error: { code: "kyb_not_approved", ngoId: ngo.id, kybStatus: ngo.kybStatus } };
  }

  const ids = request.recipientIds;
  if (ids.length === 0) return { ok: false, error: { code: "no_recipients" } };
  if (ids.length > rules.maxRecipients) return { ok: false, error: { code: "too_many_recipients", max: rules.maxRecipients } };
  const dupes = duplicates(ids);
  if (dupes.length > 0) return { ok: false, error: { code: "recipient_duplicate", recipientIds: dupes } };

  const byId = new Map(ctx.recipients.map((r) => [r.id, r]));
  const unknown = ids.filter((id) => !byId.has(id));
  if (unknown.length > 0) return { ok: false, error: { code: "recipient_unknown", recipientIds: unknown } };

  const amountCents = parseAmountCents(request.amountPerRecipient);
  if (amountCents === null) return { ok: false, error: { code: "amount_invalid" } };
  if (amountCents > rules.maxPayoutCents) return { ok: false, error: { code: "amount_over_max", maxCents: rules.maxPayoutCents } };
  if (amountCents > rules.dailyCapCents) return { ok: false, error: { code: "amount_over_cap", capCents: rules.dailyCapCents } };

  const neededCents = amountCents * ids.length;
  if (neededCents > ctx.potBalanceCents) {
    return { ok: false, error: { code: "insufficient_funds", balanceCents: ctx.potBalanceCents, neededCents } };
  }
  if (neededCents > rules.confirmAboveCents && !request.confirmedLargeRun) {
    return { ok: false, error: { code: "confirmation_required", totalCents: neededCents, thresholdCents: rules.confirmAboveCents } };
  }

  // Group by channel in order of first appearance, then schedule group by group.
  const channels: CashOutChannel[] = [];
  const members = new Map<CashOutChannel, Recipient[]>();
  for (const id of ids) {
    const recipient = byId.get(id)!;
    const channel = recipient.cashOutChannel;
    if (!members.has(channel)) {
      channels.push(channel);
      members.set(channel, []);
    }
    members.get(channel)!.push(recipient);
  }
  const ordered = channels.flatMap((c) => members.get(c)!);
  const slots = schedule(
    ordered.map(() => ({ amountCents })),
    ctx.now,
    rules,
  );
  if (slots.some((s) => s === null)) return { ok: false, error: { code: "beyond_horizon", horizonDays: rules.horizonDays } };

  const newId = ctx.newId ?? (() => globalThis.crypto.randomUUID());
  const runId = `RUN-${localNow(ctx.now, rules.timeZone).date.replaceAll("-", "")}-${newId().slice(0, 6).toUpperCase()}`;
  const payouts: PlannedPayout[] = ordered.map((recipient, i) => ({
    reference: `${runId}-${String(i + 1).padStart(3, "0")}`,
    recipientId: recipient.id,
    cashOutChannel: recipient.cashOutChannel,
    amountCents,
    scheduledDate: slots[i]!.scheduledDate,
    deferredBy: slots[i]!.deferredBy,
    state: "planned",
  }));

  const groups: ChannelGroup[] = channels.map((channel) => {
    const inGroup = payouts.filter((p) => p.cashOutChannel === channel);
    return { cashOutChannel: channel, totalCents: inGroup.reduce((sum, p) => sum + p.amountCents, 0), payouts: inGroup };
  });

  return {
    ok: true,
    plan: {
      id: runId,
      ngoId: ngo.id,
      ngoName: ngo.name,
      createdAt: ctx.now.toISOString(),
      potBalanceCents: ctx.potBalanceCents,
      totalCents: neededCents,
      remainingCents: ctx.potBalanceCents - neededCents,
      groups,
      days: [...new Set(payouts.map((p) => p.scheduledDate))].sort(),
      deferredCount: payouts.filter((p) => p.deferredBy !== null).length,
    },
  };
}
