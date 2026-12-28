import type { DirectUseCategory, Movement } from "@/features/pot/ledger";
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
  /** A payout stuck at the provider (US-09) is shown as planned: it is not paid out yet. */
  state: Exclude<PayoutState, "blocked" | "failed" | "stuck">;
  proofTypes: ProofType[];
}

/** US-25: part of a donation the fundraiser spent itself. Donors see the category and whether a receipt is on file. */
export interface TracedDirectUse {
  reference: string;
  category: DirectUseCategory;
  usedOn: string;
  cents: number;
  receiptOnFile: boolean;
}

export interface DonationTrace {
  reference: string;
  amountCents: number;
  at: string;
  payouts: TracedPayout[];
  /** US-25: direct uses by the fundraiser that this donation paid for. */
  directUses: TracedDirectUse[];
  /** Not yet planned for any payout: still in the pot. */
  inPotCents: number;
  /** Part of the donation in payouts the recipient confirmed, or in direct uses with a receipt on file: the share already proven. */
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
  const inflows = movements.filter((m) => m.amountCents > 0).sort((a, b) => a.createdAt.localeCompare(b.createdAt) || a.reference.localeCompare(b.reference));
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

  // US-25: runs (when planned) and direct uses (when recorded) spend the pot in the order they happened.
  type Outflow = { at: string; order: string; run?: PayoutRun; use?: Movement };
  const outflows: Outflow[] = [
    ...runs.map((run) => ({ at: run.createdAt, order: run.reference, run })),
    ...movements.filter((m) => m.kind === "direct-use" && m.directUse).map((use) => ({ at: use.createdAt, order: use.reference, use })),
  ].sort((a, b) => a.at.localeCompare(b.at) || a.order.localeCompare(b.order));
  const traced: TracedPayout[] = [];
  const directUses: TracedDirectUse[] = [];
  let spent = 0;
  const take = (cents: number) => {
    const from = spent;
    spent += cents;
    return Math.min(spent, end) - Math.max(from, start);
  };
  for (const o of outflows) {
    if (o.use) {
      const overlap = take(-o.use.amountCents);
      if (overlap > 0)
        directUses.push({ reference: o.use.reference, category: o.use.directUse!.category, usedOn: o.use.directUse!.usedOn, cents: overlap, receiptOnFile: Boolean(o.use.directUse!.receipt) });
      continue;
    }
    for (const p of o.run!.payouts) {
      if (p.state === "blocked" || p.state === "failed") continue;
      const overlap = take(p.amountCents);
      if (overlap <= 0) continue;
      traced.push({
        runReference: o.run!.reference,
        payoutReference: p.reference,
        recipientId: p.recipientId.slice(0, 8),
        cents: overlap,
        state: p.state === "stuck" ? "planned" : p.state,
        proofTypes: proofTypesFor(p.state),
      });
    }
  }
  const used = traced.reduce((sum, t) => sum + t.cents, 0) + directUses.reduce((sum, u) => sum + u.cents, 0);
  return {
    reference: donation.reference,
    amountCents: donation.amountCents,
    at: donation.createdAt,
    payouts: traced,
    directUses,
    inPotCents: donation.amountCents - used,
    provenCents:
      traced.filter((t) => t.state === "confirmed").reduce((sum, t) => sum + t.cents, 0) +
      directUses.filter((u) => u.receiptOnFile).reduce((sum, u) => sum + u.cents, 0),
  };
}
