import type { PhoneCheck } from "./proofs";
import type { Payout, PayoutRun } from "./run";

/**
 * US-11: reconciliation of one run. Sent payouts are matched against the
 * recipients' confirmations; the unmatched ones are listed separately; a random
 * sample of the sent payouts is proposed for phone checks, and each call result is
 * recorded. Pure; the random numbers are passed in, so tests can fix them.
 */
export const SAMPLE_SHARE = 0.1;
export const SAMPLE_MIN = 3;

export interface Reconciliation {
  /** Sent and confirmed by the recipient. */
  matched: Payout[];
  /** Sent, no confirmation yet. */
  awaiting: Payout[];
  /** Planned, blocked, failed or stuck: nothing to reconcile. */
  notSent: Payout[];
}

const sent = (p: Payout) => p.state === "paid_out" || p.state === "confirmed";

export function reconcile(run: Pick<PayoutRun, "payouts">): Reconciliation {
  return {
    matched: run.payouts.filter((p) => p.state === "confirmed"),
    awaiting: run.payouts.filter((p) => p.state === "paid_out"),
    notSent: run.payouts.filter((p) => !sent(p)),
  };
}

/** 10% of the sent payouts, at least 3, never more than there are. */
export function sampleSize(sentCount: number): number {
  return Math.min(sentCount, Math.max(SAMPLE_MIN, Math.ceil(sentCount * SAMPLE_SHARE)));
}

/** A sample can be drawn again only while no sampled payout has a call recorded. */
export function canRedraw(run: Pick<PayoutRun, "payouts" | "sample">): boolean {
  if (!run.sample) return true;
  return !run.payouts.some((p) => run.sample!.payoutIds.includes(p.id) && p.phoneCheck);
}

export type SampleOutcome = { ok: true; run: PayoutRun } | { ok: false; reason: "nothing_sent" | "calls_recorded" };

/** Draws the sample from every sent payout (matched and awaiting). `randomInt(n)` returns 0..n-1. */
export function drawSample(run: PayoutRun, randomInt: (n: number) => number, by: string, at: Date): SampleOutcome {
  const pool = run.payouts.filter(sent).map((p) => p.id);
  if (pool.length === 0) return { ok: false, reason: "nothing_sent" };
  if (!canRedraw(run)) return { ok: false, reason: "calls_recorded" };
  // Partial Fisher-Yates: every payout has the same chance.
  const ids = [...pool];
  const size = sampleSize(ids.length);
  for (let i = 0; i < size; i++) {
    const j = i + randomInt(ids.length - i);
    [ids[i], ids[j]] = [ids[j], ids[i]];
  }
  const chosen = new Set(ids.slice(0, size));
  // Kept in the run's order, so the call list reads like the run.
  const payoutIds = pool.filter((id) => chosen.has(id));
  return { ok: true, run: { ...run, sample: { payoutIds, drawnAt: at.toISOString(), drawnByName: by } } };
}

/** The sampled payouts, in the run's order. */
export function sampledPayouts(run: PayoutRun): Payout[] {
  return run.sample ? run.payouts.filter((p) => run.sample!.payoutIds.includes(p.id)) : [];
}

/** US-11: a call that reached the recipient who says the money did not arrive needs follow-up. */
export function callFlagged(c: PhoneCheck | undefined): boolean {
  return c?.outcome === "not_received";
}
