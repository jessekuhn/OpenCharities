import type { PayoutState } from "@/features/payout-adapter";
import type { PlannedPayout } from "@/features/payout-planner";
import type { CashOutChannel } from "@/lib/oc-api";

export interface PayoutEvent {
  state: PayoutState;
  at: string;
  /** Who or what caused the change: a user's display name, "simulation", or "recipient REC-001". */
  by: string;
  note: string | null;
}

export interface StoredPayout extends PlannedPayout {
  runId: string;
  ngoId: string;
  railReference: string | null;
  failureReason: string | null;
  history: PayoutEvent[];
}

export interface StoredRun {
  id: string;
  ngoId: string;
  ngoName: string;
  createdAt: string;
  createdBy: string;
  totalCents: number;
  potBalanceBeforeCents: number;
  days: string[];
  deferredCount: number;
  channels: CashOutChannel[];
  payoutReferences: string[];
}

/** One line in an NGO pot. Funding is positive, an allocation to a run is negative. */
export interface PotEntry {
  id: string;
  ngoId: string;
  kind: "funding" | "allocation";
  amountCents: number;
  at: string;
  note: string;
  runId: string | null;
}

export interface KybDecision {
  ngoId: string;
  decision: "approved";
  reviewerName: string;
  decidedAt: string;
}

export class InsufficientFundsError extends Error {
  constructor(
    readonly balanceCents: number,
    readonly neededCents: number,
  ) {
    super(`The pot holds ${balanceCents} cents, the run needs ${neededCents}.`);
    this.name = "InsufficientFundsError";
  }
}

/**
 * Everything the payout runs feature keeps. Today the in-memory store backs
 * it; a Firestore (emulator) store or OpenCharities' own database is another
 * implementation of this interface.
 */
export interface RunStore {
  readonly kind: "memory" | "firestore";
  potBalanceCents(ngoId: string): Promise<number>;
  potEntries(ngoId: string): Promise<PotEntry[]>;
  /** Saves the run with its payouts and books the allocation in one step. Rejects if the pot no longer covers it. */
  saveRun(run: StoredRun, payouts: StoredPayout[]): Promise<void>;
  getRun(runId: string): Promise<StoredRun | undefined>;
  listRuns(): Promise<StoredRun[]>;
  getPayout(reference: string): Promise<StoredPayout | undefined>;
  listPayouts(filter: { runId?: string; recipientId?: string }): Promise<StoredPayout[]>;
  savePayout(payout: StoredPayout): Promise<void>;
  kybDecision(ngoId: string): Promise<KybDecision | undefined>;
  saveKybDecision(decision: KybDecision): Promise<void>;
}
