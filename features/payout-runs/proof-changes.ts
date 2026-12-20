import { MAX_DOCUMENTS_PER_PAYOUT, type PayoutDocument, type PhoneCheck } from "./proofs";
import type { PayoutRun } from "./run";

/** US-27: pure changes to a run; null when the payout cannot take the proof. */
const paid = (state: string) => state === "paid_out" || state === "confirmed";

export function addDocument(run: PayoutRun, payoutId: string, doc: PayoutDocument): PayoutRun | null {
  const p = run.payouts.find((x) => x.id === payoutId);
  if (!p || !paid(p.state) || (p.documents?.length ?? 0) >= MAX_DOCUMENTS_PER_PAYOUT) return null;
  return { ...run, payouts: run.payouts.map((x) => (x.id === payoutId ? { ...x, documents: [...(x.documents ?? []), doc] } : x)) };
}

/** US-29: share a document with donors or hide it again; a sensitive recipient's files are never shared. */
export function setShareable(run: PayoutRun, payoutId: string, docId: string, shareable: boolean, recipientSensitive: boolean): PayoutRun | null {
  if (shareable && recipientSensitive) return null;
  const p = run.payouts.find((x) => x.id === payoutId);
  if (!p?.documents?.some((d) => d.id === docId)) return null;
  return {
    ...run,
    payouts: run.payouts.map((x) => (x.id === payoutId ? { ...x, documents: x.documents!.map((d) => (d.id === docId ? { ...d, shareable } : d)) } : x)),
  };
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
