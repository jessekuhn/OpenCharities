import type { Movement } from "@/features/pot/ledger";
import type { PayoutRun, PayoutState } from "@/features/payout-runs/run";

/**
 * US-15: follows one donation from the pot to the payouts it paid for.
 * First in, first out: payouts spend the pot's money in the order it arrived
 * (top-ups and donations alike), so each euro of a donation lands in concrete
 * payouts. Blocked and failed payouts hold no money and are skipped. Pure.
 */
export type ProofType = "provider_report" | "recipient_confirmed";

export interface TracedPayout {
  runReference: string;
  payoutReference: string;
  /** Short recipient ID only: donors never see names or places. */
  recipientId: string;
  /** The part of this payout paid from the donation. */
  cents: number;
  state: Exclude<PayoutState, "blocked" | "failed">;
  proofTypes: ProofType[];
}

export interface DonationTrace {
  reference: string;
  amountCents: number;
  at: string;
  payouts: TracedPayout[];
  /** Not yet planned for any payout: still in the pot. */
  inPotCents: number;
  /** Part of the donation in payouts the recipient confirmed: the share already proven. */
  provenCents: number;
}

export function proofTypesFor(state: PayoutState): ProofType[] {
  if (state === "confirmed") return ["provider_report", "recipient_confirmed"];
  if (state === "paid_out") return ["provider_report"];
  return [];
}

/**
 * @param movements the pot's movements in any order
 * @param runs the fundraiser's runs in any order
 */
export function traceDonation(reference: string, movements: readonly Movement[], runs: readonly PayoutRun[]): DonationTrace | null {
  const inflows = movements.filter((m) => m.kind !== "payout").sort((a, b) => a.createdAt.localeCompare(b.createdAt) || a.reference.localeCompare(b.reference));
  const donation = inflows.find((m) => m.kind === "donation" && m.reference === reference);
  if (!donation) return null;

  // Money that arrived before this donation is spent first.
  let before = 0;
  for (const m of inflows) {
    if (m === donation) break;
    before += m.amountCents;
  }
  const start = before;
  const end = before + donation.amountCents;

  const ordered = [...runs].sort((a, b) => a.createdAt.localeCompare(b.createdAt) || a.reference.localeCompare(b.reference));
  const traced: TracedPayout[] = [];
  let spent = 0;
  for (const run of ordered) {
    for (const p of run.payouts) {
      if (p.state === "blocked" || p.state === "failed") continue;
      const from = spent;
      const to = spent + p.amountCents;
      spent = to;
      const overlap = Math.min(to, end) - Math.max(from, start);
      if (overlap <= 0) continue;
      traced.push({
        runReference: run.reference,
        payoutReference: p.reference,
        recipientId: p.recipientId.slice(0, 8),
        cents: overlap,
        state: p.state,
        proofTypes: proofTypesFor(p.state),
      });
    }
  }
  const used = traced.reduce((sum, t) => sum + t.cents, 0);
  return {
    reference: donation.reference,
    amountCents: donation.amountCents,
    at: donation.createdAt,
    payouts: traced,
    inPotCents: donation.amountCents - used,
    provenCents: traced.filter((t) => t.state === "confirmed").reduce((sum, t) => sum + t.cents, 0),
  };
}
