import type { PayoutState } from "@/features/payout-adapter";
import type { CashOutChannel, PayoutBatch } from "@/lib/oc-api";

export type ReconState = "break" | "pending" | "matched";

/** Why a line has its state. The screen turns each into a plain-language sentence. */
export type ReconReason =
  | "landed_in_full"
  | "rail_failed"
  | "rail_unconfirmed"
  | "recipient_disputed"
  | "in_flight"
  | "not_yet_sent";

export interface ReconLine {
  id: string;
  kind: "batch" | "run";
  ngoId: string;
  date: string;
  channels: CashOutChannel[];
  payouts: number;
  /** What the payment side (the NGO's pot) says left. */
  paymentSideCents: number;
  /** What the payout side (the rail and the recipients) says landed. */
  payoutSideCents: number;
  differenceCents: number;
  state: ReconState;
  reason: ReconReason;
}

const toCents = (eur: number) => Math.round(eur * 100);

/**
 * A batch from the platform's history. The fixtures carry one status per
 * batch, so the payout side is read from it: completed means the rail reports
 * the full amount landed, failed means nothing landed, reconciling means the
 * rail has not confirmed what it paid.
 */
export function reconcileBatch(batch: PayoutBatch): ReconLine {
  const left = toCents(batch.totalEur);
  const base = {
    id: batch.id,
    kind: "batch" as const,
    ngoId: batch.ngoId,
    date: batch.plannedDate,
    channels: [batch.cashOutChannel],
    payouts: batch.numPayouts,
    paymentSideCents: left,
  };
  switch (batch.status) {
    case "completed":
      return { ...base, payoutSideCents: left, differenceCents: 0, state: "matched", reason: "landed_in_full" };
    case "failed":
      return { ...base, payoutSideCents: 0, differenceCents: left, state: "break", reason: "rail_failed" };
    case "reconciling":
      return { ...base, payoutSideCents: 0, differenceCents: left, state: "break", reason: "rail_unconfirmed" };
    case "in_progress":
      return { ...base, payoutSideCents: 0, differenceCents: left, state: "pending", reason: "in_flight" };
    case "planned":
    case "scheduled":
      return { ...base, payoutSideCents: 0, differenceCents: left, state: "pending", reason: "not_yet_sent" };
  }
}

export interface RunPayoutForRecon {
  amountCents: number;
  state: PayoutState;
  cashOutChannel: CashOutChannel;
  /** True when the recipient said the money did not arrive. */
  disputed: boolean;
}

/** A run made in this tool: the pot allocated the total; the payout side counts what was delivered or confirmed. */
export function reconcileRun(
  run: { id: string; ngoId: string; createdAt: string; totalCents: number },
  payouts: RunPayoutForRecon[],
): ReconLine {
  const landed = payouts
    .filter((p) => p.state === "delivered" || p.state === "confirmed")
    .reduce((sum, p) => sum + p.amountCents, 0);
  const failed = payouts.filter((p) => p.state === "failed");
  const waiting = payouts.some((p) => p.state === "planned" || p.state === "sent");
  const base = {
    id: run.id,
    kind: "run" as const,
    ngoId: run.ngoId,
    date: run.createdAt.slice(0, 10),
    channels: [...new Set(payouts.map((p) => p.cashOutChannel))],
    payouts: payouts.length,
    paymentSideCents: run.totalCents,
    payoutSideCents: landed,
    differenceCents: run.totalCents - landed,
  };
  if (failed.length > 0) {
    return { ...base, state: "break", reason: failed.some((p) => p.disputed) ? "recipient_disputed" : "rail_failed" };
  }
  if (waiting) {
    return { ...base, state: "pending", reason: payouts.some((p) => p.state === "sent") ? "in_flight" : "not_yet_sent" };
  }
  return { ...base, state: landed === run.totalCents ? "matched" : "break", reason: "landed_in_full" };
}

const ORDER: Record<ReconState, number> = { break: 0, pending: 1, matched: 2 };

/** Breaks first, then pending, then matched; newest first inside each group. */
export function sortForReview(lines: ReconLine[]): ReconLine[] {
  return [...lines].sort((a, b) => ORDER[a.state] - ORDER[b.state] || b.date.localeCompare(a.date));
}
