import { randomUUID } from "node:crypto";
import type { Recipient } from "@/features/recipients";
import type { Block } from "@/features/restrictions/lists";
import type { DocumentStore } from "@/lib/store";
import type { RoutePlan } from "./route-plan";
import { confirmPayout, payOutRun, planRun, type ConfirmationSecret, type ConfirmOutcome, type Payout, type PayoutRun, type ProviderOutcome, type RunRefusal } from "./run";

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
    blocksFor?: (recipient: Recipient) => Block[],
    marksFor?: (recipient: Recipient) => string[],
    planFor?: (recipient: Recipient) => RoutePlan,
  ): Promise<{ ok: true; run: PayoutRun } | { ok: false; refusal: RunRefusal }>;
  /** True when the recipient appears in any run (US-03 then archives instead of deleting). */
  hasPayoutsFor(recipientId: string): Promise<boolean>;
  /**
   * US-13: pays out the run's planned payouts (simulated); returns the ones paid now.
   * US-05: payouts in `blocksNow` (by payout id) are blocked instead.
   */
  payOut(
    runId: string,
    secrets: ReadonlyMap<string, ConfirmationSecret>,
    at: Date,
    blocksNow?: ReadonlyMap<string, Block[]>,
    failsNow?: ReadonlyMap<string, ProviderOutcome>,
  ): Promise<{ paid: Payout[]; blocked: Payout[]; failed: Payout[]; stuck: Payout[] }>;
  /**
   * US-13: the recipient confirms. `matches` checks the link token or code against
   * the payout, so an outdated or wrong secret confirms nothing.
   */
  confirm(runId: string, payoutId: string, matches: (p: Payout) => boolean, at: Date): Promise<ConfirmOutcome | null>;
  /** US-27: changes one run under the store's lock; `change` returns null to leave it as is. */
  updateRun(runId: string, change: (run: PayoutRun) => PayoutRun | null): Promise<PayoutRun | null>;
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
    async create(recipients, amountEachCents, balanceCents, createdBy, at, blocksFor, marksFor, planFor) {
      let outcome: { ok: true; run: PayoutRun } | { ok: false; refusal: RunRefusal } = { ok: false, refusal: { reason: "no_recipients" } };
      await store.update<RunsDocument>(DOCUMENT, (current) => {
        const existingRuns = current?.runs ?? [];
        outcome = planRun({ recipients, amountEachCents, balanceCents, existingRuns, blocksFor, marksFor, planFor }, { runId: randomUUID(), payoutId: randomUUID }, createdBy, at);
        return outcome.ok ? { runs: [...existingRuns, outcome.run] } : { runs: existingRuns };
      });
      return outcome;
    },
    async payOut(runId, secrets, at, blocksNow, failsNow) {
      let outcome: { paid: Payout[]; blocked: Payout[]; failed: Payout[]; stuck: Payout[] } = { paid: [], blocked: [], failed: [], stuck: [] };
      await store.update<RunsDocument>(DOCUMENT, (current) => {
        const all = current?.runs ?? [];
        return {
          runs: all.map((run) => {
            if (run.id !== runId) return run;
            const result = payOutRun(run, secrets, at, blocksNow, failsNow);
            outcome = { paid: result.paid, blocked: result.blocked, failed: result.failed, stuck: result.stuck };
            return result.run;
          }),
        };
      });
      return outcome;
    },
    async confirm(runId, payoutId, matches, at) {
      let outcome: ConfirmOutcome | null = null;
      await store.update<RunsDocument>(DOCUMENT, (current) => {
        const all = current?.runs ?? [];
        return {
          runs: all.map((run) => {
            if (run.id !== runId) return run;
            return {
              ...run,
              payouts: run.payouts.map((p) => {
                if (p.id !== payoutId || !matches(p)) return p;
                outcome = confirmPayout(p, at);
                return outcome.ok ? outcome.payout : p;
              }),
            };
          }),
        };
      });
      return outcome;
    },
    async updateRun(runId, change) {
      let updated: PayoutRun | null = null;
      await store.update<RunsDocument>(DOCUMENT, (current) => ({
        runs: (current?.runs ?? []).map((run) => {
          if (run.id !== runId) return run;
          updated = change(run);
          return updated ?? run;
        }),
      }));
      return updated;
    },
    async hasPayoutsFor(recipientId) {
      return (await runs()).some((r) => r.payouts.some((p) => p.recipientId === recipientId));
    },
  };
}
