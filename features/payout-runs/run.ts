import type { Recipient } from "@/features/recipients";

/**
 * US-04: a payout run turns a pot and a list of recipients into planned payouts.
 * Pure rules; amounts are integer euro cents.
 */
export type PayoutState = "planned";

/** How the money would travel. Both are simulated in this prototype (US-18). */
export type PayoutRoute = "sepa-simulated" | "wallet-testnet-simulated";

export interface Payout {
  id: string;
  /** Unique per fundraiser, e.g. PO-0001. */
  reference: string;
  recipientId: string;
  /** Name at the time of planning, so the run reads the same after edits. */
  recipientName: string;
  amountCents: number;
  route: PayoutRoute;
  state: PayoutState;
}

export interface PayoutRun {
  id: string;
  /** Unique per fundraiser, e.g. RUN-0001. */
  reference: string;
  amountEachCents: number;
  createdAt: string;
  createdBy: string;
  payouts: Payout[];
}

export function routeFor(recipient: Pick<Recipient, "method">): PayoutRoute {
  return recipient.method === "bank" ? "sepa-simulated" : "wallet-testnet-simulated";
}

export function runTotalCents(run: Pick<PayoutRun, "payouts">): number {
  return run.payouts.reduce((sum, p) => sum + p.amountCents, 0);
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
  | { reason: "above_available"; neededCents: number; availableCents: number; balanceCents: number; reservedCents: number };

export interface PlanInput {
  recipients: readonly Recipient[];
  amountEachCents: number;
  balanceCents: number;
  existingRuns: readonly PayoutRun[];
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

  const reserved = reservedCents(existingRuns);
  const available = balanceCents - reserved;
  const needed = amountEachCents * recipients.length;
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
      payouts: recipients.map((r, i) => ({
        id: ids.payoutId(),
        reference: sequence("PO", payoutsSoFar + i + 1),
        recipientId: r.id,
        recipientName: r.name,
        amountCents: amountEachCents,
        route: routeFor(r),
        state: "planned",
      })),
    },
  };
}
