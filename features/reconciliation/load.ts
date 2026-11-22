import { getRunStore } from "@/features/payout-runs";
import { getBatchProvider } from "./batch-provider";
import { reconcileBatch, reconcileRun, sortForReview, type ReconLine } from "./reconcile";

/** Both sides for every batch in the platform history and every run made in this tool. */
export async function loadReconciliation(): Promise<ReconLine[]> {
  const store = getRunStore();
  const [batches, runs] = await Promise.all([getBatchProvider().listAll(), store.listRuns()]);
  const runLines = await Promise.all(
    runs.map(async (run) => {
      const payouts = await store.listPayouts({ runId: run.id });
      return reconcileRun(
        run,
        payouts.map((p) => ({
          amountCents: p.amountCents,
          state: p.state,
          cashOutChannel: p.cashOutChannel,
          disputed: p.history.some((h) => h.state === "failed" && h.by.startsWith("recipient")),
        })),
      );
    }),
  );
  return sortForReview([...runLines, ...batches.map(reconcileBatch)]);
}
