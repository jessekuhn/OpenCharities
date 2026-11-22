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

/** Something a person should hear about. Rendered in their language when shown. */
export type NotificationKind = "run_created" | "run_executed" | "payout_ready" | "payout_confirmed" | "payout_disputed" | "ngo_approved";

export interface StoredNotification {
  id: string;
  at: string;
  /** "planners" for NGO staff, or "recipient:REC-001" for one recipient. */
  audience: string;
  kind: NotificationKind;
  params: Record<string, string | number>;
  /** Where the notification leads, a path without locale. */
  href: string;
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
  addNotification(notification: StoredNotification): Promise<void>;
  /** Newest first, for any of the given audiences. */
  listNotifications(audiences: string[], limit: number): Promise<StoredNotification[]>;
  /** When this account last opened its notifications (ISO time), or null. */
  notificationsSeenAt(email: string): Promise<string | null>;
  markNotificationsSeen(email: string, at: string): Promise<void>;
}
