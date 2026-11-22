import { getRunStore } from "@/features/payout-runs";
import { getBatchProvider } from "@/features/reconciliation";
import type { CashOutChannel } from "@/lib/oc-api";
import { buildClosingReport, type ClosingReport } from "./fees";

export interface ReportListItem {
  id: string;
  kind: "batch" | "run";
  ngoId: string;
  date: string;
  leftCents: number;
}

const toCents = (eur: number) => Math.round(eur * 100);

/** Runs made here (only what was actually sent) and completed batches from the platform history. */
export async function listReports(): Promise<ReportListItem[]> {
  const store = getRunStore();
  const [batches, runs] = await Promise.all([getBatchProvider().listAll(), store.listRuns()]);
  const runItems = (
    await Promise.all(
      runs.map(async (run) => {
        const sent = (await store.listPayouts({ runId: run.id })).filter((p) => p.state === "delivered" || p.state === "confirmed");
        return {
          id: run.id,
          kind: "run" as const,
          ngoId: run.ngoId,
          date: run.createdAt.slice(0, 10),
          leftCents: sent.reduce((s, p) => s + p.amountCents, 0),
        };
      }),
    )
  ).filter((r) => r.leftCents > 0);
  const batchItems = batches
    .filter((b) => b.status === "completed")
    .map((b) => ({ id: b.id, kind: "batch" as const, ngoId: b.ngoId, date: b.plannedDate, leftCents: toCents(b.totalEur) }));
  return [...runItems, ...batchItems.sort((a, b) => b.date.localeCompare(a.date))];
}

export async function loadClosingReport(id: string): Promise<ClosingReport | undefined> {
  const store = getRunStore();
  const run = await store.getRun(id);
  if (run) {
    const sent = (await store.listPayouts({ runId: id })).filter((p) => p.state === "delivered" || p.state === "confirmed");
    if (sent.length === 0) return undefined;
    const groups = new Map<CashOutChannel, { payouts: number; cents: number }>();
    for (const p of sent) {
      const g = groups.get(p.cashOutChannel) ?? { payouts: 0, cents: 0 };
      groups.set(p.cashOutChannel, { payouts: g.payouts + 1, cents: g.cents + p.amountCents });
    }
    return buildClosingReport({ id, ngoId: run.ngoId, groups: [...groups].map(([channel, g]) => ({ channel, ...g })) });
  }
  const batch = (await getBatchProvider().listAll()).find((b) => b.id === id && b.status === "completed");
  if (!batch) return undefined;
  return buildClosingReport({
    id,
    ngoId: batch.ngoId,
    groups: [{ channel: batch.cashOutChannel, payouts: batch.numPayouts, cents: toCents(batch.totalEur) }],
  });
}
