import type { Block } from "@/features/restrictions/lists";
import type { PayoutRun, PayoutState, ProviderFailure } from "@/features/payout-runs/run";

/** US-20: what OC admins see across fundraisers. Pure; recipients by ID only. */
export interface FundraiserRow {
  fundraiserId: string;
  runs: number;
  payouts: number;
  failed: number;
  /** US-09: accepted by the provider, never completed. */
  stuck: number;
  blocked: number;
  paidCents: number;
}

export interface ProblemPayout {
  fundraiserId: string;
  runId: string;
  runReference: string;
  payoutReference: string;
  recipientId: string;
  amountCents: number;
  state: Extract<PayoutState, "failed" | "stuck" | "blocked">;
  failure?: ProviderFailure;
  blocks?: Block[];
  at: string;
}

export interface RunRow {
  fundraiserId: string;
  runId: string;
  runReference: string;
  createdAt: string;
  payouts: number;
  failed: number;
  /** US-09: accepted by the provider, never completed. */
  stuck: number;
  blocked: number;
}

const paid = (s: PayoutState) => s === "paid_out" || s === "confirmed";

export function summarize(runsByFundraiser: ReadonlyArray<{ fundraiserId: string; runs: readonly PayoutRun[] }>) {
  const rows: FundraiserRow[] = [];
  const problems: ProblemPayout[] = [];
  const runs: RunRow[] = [];
  for (const { fundraiserId, runs: list } of runsByFundraiser) {
    const all = list.flatMap((r) => r.payouts);
    rows.push({
      fundraiserId,
      runs: list.length,
      payouts: all.length,
      failed: all.filter((p) => p.state === "failed").length,
      stuck: all.filter((p) => p.state === "stuck").length,
      blocked: all.filter((p) => p.state === "blocked").length,
      paidCents: all.filter((p) => paid(p.state)).reduce((sum, p) => sum + p.amountCents, 0),
    });
    for (const run of list) {
      runs.push({
        fundraiserId,
        runId: run.id,
        runReference: run.reference,
        createdAt: run.createdAt,
        payouts: run.payouts.length,
        failed: run.payouts.filter((p) => p.state === "failed").length,
        stuck: run.payouts.filter((p) => p.state === "stuck").length,
        blocked: run.payouts.filter((p) => p.state === "blocked").length,
      });
      for (const p of run.payouts) {
        if (p.state !== "failed" && p.state !== "stuck" && p.state !== "blocked") continue;
        problems.push({
          fundraiserId,
          runId: run.id,
          runReference: run.reference,
          payoutReference: p.reference,
          recipientId: p.recipientId.slice(0, 8),
          amountCents: p.amountCents,
          state: p.state,
          ...(p.failure ? { failure: p.failure.code } : {}),
          ...(p.blocks ? { blocks: p.blocks } : {}),
          at: p.failure?.at ?? p.stuckAt ?? p.blockedAt ?? run.createdAt,
        });
      }
    }
  }
  const total: FundraiserRow = rows.reduce(
    (t, r) => ({ ...t, runs: t.runs + r.runs, payouts: t.payouts + r.payouts, failed: t.failed + r.failed, stuck: t.stuck + r.stuck, blocked: t.blocked + r.blocked, paidCents: t.paidCents + r.paidCents }),
    { fundraiserId: "", runs: 0, payouts: 0, failed: 0, stuck: 0, blocked: 0, paidCents: 0 },
  );
  problems.sort((a, b) => b.at.localeCompare(a.at));
  runs.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  return { rows, total, problems, runs };
}
