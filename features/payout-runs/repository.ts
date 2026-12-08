import { randomUUID } from "node:crypto";
import type { Recipient } from "@/features/recipients";
import type { DocumentStore } from "@/lib/store";
import { planRun, type PayoutRun, type RunRefusal } from "./run";

interface RunsDocument {
  runs: PayoutRun[];
}

/** Storage seam for one fundraiser's payout runs. */
export interface PayoutRunRepository {
  /** Newest first. */
  list(): Promise<PayoutRun[]>;
  get(id: string): Promise<PayoutRun | null>;
  /**
   * Plans and stores a run. The availability check runs under the store's lock,
   * so two runs created at the same moment cannot both spend the same euros.
   */
  create(
    recipients: readonly Recipient[],
    amountEachCents: number,
    balanceCents: number,
    createdBy: string,
    at: Date,
  ): Promise<{ ok: true; run: PayoutRun } | { ok: false; refusal: RunRefusal }>;
  /** True when the recipient appears in any run (US-03 then archives instead of deleting). */
  hasPayoutsFor(recipientId: string): Promise<boolean>;
}

/** One document per fundraiser (US-01). */
export function createStorePayoutRunRepository(store: DocumentStore, fundraiserId: string): PayoutRunRepository {
  const DOCUMENT = `runs-${fundraiserId}`;
  const runs = async () => (await store.get<RunsDocument>(DOCUMENT))?.runs ?? [];
  return {
    async list() {
      return [...(await runs())].reverse();
    },
    async get(id) {
      return (await runs()).find((r) => r.id === id) ?? null;
    },
    async create(recipients, amountEachCents, balanceCents, createdBy, at) {
      let outcome: { ok: true; run: PayoutRun } | { ok: false; refusal: RunRefusal } = { ok: false, refusal: { reason: "no_recipients" } };
      await store.update<RunsDocument>(DOCUMENT, (current) => {
        const existingRuns = current?.runs ?? [];
        outcome = planRun({ recipients, amountEachCents, balanceCents, existingRuns }, { runId: randomUUID(), payoutId: randomUUID }, createdBy, at);
        return outcome.ok ? { runs: [...existingRuns, outcome.run] } : { runs: existingRuns };
      });
      return outcome;
    },
    async hasPayoutsFor(recipientId) {
      return (await runs()).some((r) => r.payouts.some((p) => p.recipientId === recipientId));
    },
  };
}
