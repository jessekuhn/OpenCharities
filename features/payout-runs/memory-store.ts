import {
  InsufficientFundsError,
  type KybDecision,
  type PotEntry,
  type RunStore,
  type StoredNotification,
  type StoredPayout,
  type StoredRun,
} from "./store";

/**
 * Simulated test funding staged for the demo preconditions: NGO-001 holds at
 * least 2,500.00. NGO-004 is funded too, so a run succeeds once its KYB review
 * is approved. These are simulated entries, not money.
 */
export const SEED_FUNDING_CENTS: Readonly<Record<string, number>> = {
  "NGO-001": 2_500_00,
  "NGO-004": 1_000_00,
};

const clone = <T>(value: T): T => structuredClone(value);

/** Keeps everything in process memory. Data survives browser restarts and is gone when the server stops. */
export function createMemoryRunStore(seed: Readonly<Record<string, number>> = SEED_FUNDING_CENTS, seededAt = new Date()): RunStore {
  const entries: PotEntry[] = Object.entries(seed).map(([ngoId, amountCents]) => ({
    id: `FUND-${ngoId}`,
    ngoId,
    kind: "funding",
    amountCents,
    at: seededAt.toISOString(),
    note: "Simulated test funding",
    runId: null,
  }));
  const runs = new Map<string, StoredRun>();
  const payouts = new Map<string, StoredPayout>();
  const decisions = new Map<string, KybDecision>();
  const notifications: StoredNotification[] = [];
  const seenAt = new Map<string, string>();

  const balance = (ngoId: string) => entries.filter((e) => e.ngoId === ngoId).reduce((sum, e) => sum + e.amountCents, 0);

  return {
    kind: "memory",
    potBalanceCents(ngoId) {
      return Promise.resolve(balance(ngoId));
    },
    potEntries(ngoId) {
      return Promise.resolve(clone(entries.filter((e) => e.ngoId === ngoId)));
    },
    saveRun(run, runPayouts) {
      // Check and book synchronously, so two runs can never both spend the same money.
      const available = balance(run.ngoId);
      if (run.totalCents > available) return Promise.reject(new InsufficientFundsError(available, run.totalCents));
      entries.push({
        id: `ALLOC-${run.id}`,
        ngoId: run.ngoId,
        kind: "allocation",
        amountCents: -run.totalCents,
        at: run.createdAt,
        note: `Allocated to run ${run.id}`,
        runId: run.id,
      });
      runs.set(run.id, clone(run));
      for (const p of runPayouts) payouts.set(p.reference, clone(p));
      return Promise.resolve();
    },
    getRun(runId) {
      const run = runs.get(runId);
      return Promise.resolve(run ? clone(run) : undefined);
    },
    listRuns() {
      return Promise.resolve(clone([...runs.values()].sort((a, b) => b.createdAt.localeCompare(a.createdAt))));
    },
    getPayout(reference) {
      const payout = payouts.get(reference);
      return Promise.resolve(payout ? clone(payout) : undefined);
    },
    listPayouts(filter) {
      const list = [...payouts.values()].filter(
        (p) => (!filter.runId || p.runId === filter.runId) && (!filter.recipientId || p.recipientId === filter.recipientId),
      );
      return Promise.resolve(clone(list.sort((a, b) => a.reference.localeCompare(b.reference))));
    },
    savePayout(payout) {
      if (!payouts.has(payout.reference)) return Promise.reject(new Error(`Unknown payout ${payout.reference}.`));
      payouts.set(payout.reference, clone(payout));
      return Promise.resolve();
    },
    kybDecision(ngoId) {
      const decision = decisions.get(ngoId);
      return Promise.resolve(decision ? clone(decision) : undefined);
    },
    saveKybDecision(decision) {
      decisions.set(decision.ngoId, clone(decision));
      return Promise.resolve();
    },
    addNotification(notification) {
      notifications.push(clone(notification));
      return Promise.resolve();
    },
    listNotifications(audiences, limit) {
      const wanted = new Set(audiences);
      const list = notifications.filter((n) => wanted.has(n.audience)).sort((a, b) => b.at.localeCompare(a.at) || b.id.localeCompare(a.id));
      return Promise.resolve(clone(list.slice(0, limit)));
    },
    notificationsSeenAt(email) {
      return Promise.resolve(seenAt.get(email) ?? null);
    },
    markNotificationsSeen(email, at) {
      seenAt.set(email, at);
      return Promise.resolve();
    },
  };
}

const GLOBAL_KEY = Symbol.for("group05.runStore");

/** One store per server process, kept on globalThis so dev-server reloads do not wipe it. */
export function getMemoryRunStore(): RunStore {
  const holder = globalThis as unknown as Record<symbol, RunStore | undefined>;
  holder[GLOBAL_KEY] ??= createMemoryRunStore();
  return holder[GLOBAL_KEY];
}
