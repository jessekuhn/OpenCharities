import type { Movement } from "@/features/pot/ledger";
import { balanceCents } from "@/features/pot/ledger";
import { reservedCents, type Payout, type PayoutRun } from "@/features/payout-runs/run";

/** What the overview shows once a workspace has money or runs. Pure; derived from the pot and the runs. */
export interface DayFlow {
  /** YYYY-MM-DD, UTC. */
  day: string;
  inCents: number;
  outCents: number;
}

export type Activity =
  | { kind: "top-up" | "donation" | "direct-use"; at: string; reference: string; cents: number }
  | { kind: "run_planned" | "run_paid"; at: string; reference: string; runId: string; cents: number; count: number }
  | { kind: "confirmed" | "failed" | "stuck"; at: string; reference: string; runId: string; cents: number; name: string };

export interface Dashboard {
  balanceCents: number;
  availableCents: number;
  /** Where the money is now, from still free to confirmed by the recipient. */
  stages: { stage: "available" | "reserved" | "sent" | "confirmed"; cents: number; payouts: number }[];
  /** Failed or stuck payouts, newest run first. */
  attention: { payout: Payout; runId: string }[];
  /** Paid out, not confirmed by the recipient yet. */
  openConfirmations: number;
  /** The last days up to today, oldest first. */
  flow: DayFlow[];
  /** Newest first. */
  activity: Activity[];
}

const DAY_MS = 86_400_000;
const sum = (payouts: readonly Payout[]) => payouts.reduce((n, p) => n + p.amountCents, 0);

export function buildDashboard(movements: readonly Movement[], runs: readonly PayoutRun[], now: Date, days = 14, maxActivity = 8): Dashboard {
  const payouts = runs.flatMap((r) => r.payouts.map((payout) => ({ payout, runId: r.id })));
  const inState = (...states: Payout["state"][]) => payouts.map((p) => p.payout).filter((p) => states.includes(p.state));
  const balance = balanceCents(movements);
  const reserved = reservedCents(runs);
  const sent = inState("paid_out");
  const confirmed = inState("confirmed");

  const flow: DayFlow[] = Array.from({ length: days }, (_, i) => ({ day: new Date(now.getTime() - (days - 1 - i) * DAY_MS).toISOString().slice(0, 10), inCents: 0, outCents: 0 }));
  const byDay = new Map(flow.map((f) => [f.day, f]));
  for (const m of movements) {
    const f = byDay.get(m.createdAt.slice(0, 10));
    if (!f) continue;
    if (m.amountCents > 0) f.inCents += m.amountCents;
    else f.outCents -= m.amountCents;
  }

  const activity: Activity[] = movements.flatMap((m) =>
    m.kind === "top-up" || m.kind === "donation" || m.kind === "direct-use" ? [{ kind: m.kind, at: m.createdAt, reference: m.reference, cents: Math.abs(m.amountCents) }] : [],
  );
  for (const r of runs) {
    activity.push({ kind: "run_planned", at: r.createdAt, reference: r.reference, runId: r.id, cents: r.amountEachCents * r.payouts.length, count: r.payouts.length });
    const paid = r.payouts.filter((p) => p.paidOutAt);
    if (paid.length > 0) activity.push({ kind: "run_paid", at: paid.map((p) => p.paidOutAt!).sort().at(-1)!, reference: r.reference, runId: r.id, cents: sum(paid), count: paid.length });
    for (const p of r.payouts) {
      const base = { reference: p.reference, runId: r.id, cents: p.amountCents, name: p.recipientName };
      if (p.confirmedAt) activity.push({ kind: "confirmed", at: p.confirmedAt, ...base });
      if (p.state === "failed" && p.failure) activity.push({ kind: "failed", at: p.failure.at, ...base });
      if (p.state === "stuck" && p.stuckAt) activity.push({ kind: "stuck", at: p.stuckAt, ...base });
    }
  }

  return {
    balanceCents: balance,
    availableCents: balance - reserved,
    stages: [
      { stage: "available", cents: balance - reserved, payouts: 0 },
      { stage: "reserved", cents: reserved, payouts: inState("planned", "stuck").length },
      { stage: "sent", cents: sum(sent), payouts: sent.length },
      { stage: "confirmed", cents: sum(confirmed), payouts: confirmed.length },
    ],
    attention: payouts.filter((p) => p.payout.state === "failed" || p.payout.state === "stuck"),
    openConfirmations: sent.length,
    flow,
    activity: activity.sort((a, b) => b.at.localeCompare(a.at)).slice(0, maxActivity),
  };
}
