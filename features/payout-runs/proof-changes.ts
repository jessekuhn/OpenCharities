import type { PayoutDocument, PhoneCheck } from "./proofs";
import type { PayoutRun } from "./run";

/** US-27: pure changes to a run; null when the payout cannot take the proof. */
const paid = (state: string) => state === "paid_out" || state === "confirmed";

export function addDocument(run: PayoutRun, payoutId: string, doc: PayoutDocument): PayoutRun | null {
  const p = run.payouts.find((x) => x.id === payoutId);
  if (!p || !paid(p.state)) return null;
  return { ...run, payouts: run.payouts.map((x) => (x.id === payoutId ? { ...x, documents: [...(x.documents ?? []), doc] } : x)) };
}

export function recordPhoneCheck(run: PayoutRun, payoutId: string, check: PhoneCheck): PayoutRun | null {
  const p = run.payouts.find((x) => x.id === payoutId);
  if (!p || !paid(p.state) || p.phoneCheck) return null;
  return { ...run, payouts: run.payouts.map((x) => (x.id === payoutId ? { ...x, phoneCheck: check } : x)) };
}

/** Test mode only: moves every pay-out date (and settlement date) of the run back by `days`. */
export function simulateDaysPassing(run: PayoutRun, days: number): PayoutRun | null {
  if (!run.payouts.some((p) => p.paidOutAt)) return null;
  const shift = (iso: string) => new Date(new Date(iso).getTime() - days * 24 * 60 * 60 * 1000).toISOString();
  return {
    ...run,
    simulatedDaysPassed: (run.simulatedDaysPassed ?? 0) + days,
    payouts: run.payouts.map((p) => (p.paidOutAt ? { ...p, paidOutAt: shift(p.paidOutAt) } : p)),
  };
}
