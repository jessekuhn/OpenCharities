import type { Payout } from "@/features/payout-runs/run";

/**
 * US-14: what a donor or anyone with a proof link may see of one payout.
 * Built field by field (never by copying the payout or recipient), so nothing
 * else can leak. A sensitive recipient shows only the recipient ID and country.
 */
export interface ProofPayout {
  reference: string;
  /** Short recipient ID, e.g. "1a2b3c4d"; always shown. */
  recipientId: string;
  /** Null for sensitive recipients. */
  name: string | null;
  country: string;
  /** Null for sensitive recipients or when no region is set. */
  region: string | null;
  sensitive: boolean;
  amountCents: number;
  state: "planned" | "paid_out" | "confirmed";
  paidOutAt: string | null;
  confirmedAt: string | null;
  /** US-29: documents marked shareable; always empty for sensitive recipients. */
  documents: { id: string; name: string; uploadedAt: string }[];
}

export interface ProofRecipient {
  name: string;
  country: string;
  region?: string;
  sensitive?: boolean;
}

/**
 * Blocked and failed payouts (US-20) are left out: nothing was paid, and showing them would reveal
 * a restriction (US-05). An unknown recipient is treated as sensitive.
 */
export function toProofPayout(p: Payout, recipient: ProofRecipient | undefined): ProofPayout | null {
  if (p.state === "blocked" || p.state === "failed") return null;
  const sensitive = !recipient || recipient.sensitive === true;
  return {
    reference: p.reference,
    recipientId: p.recipientId.slice(0, 8),
    name: sensitive ? null : recipient.name,
    country: recipient?.country ?? "",
    region: sensitive ? null : (recipient.region ?? null),
    sensitive,
    amountCents: p.amountCents,
    // US-09: to donors a payout stuck at the provider is simply not paid out yet.
    state: p.state === "stuck" ? "planned" : p.state,
    paidOutAt: p.paidOutAt ?? null,
    confirmedAt: p.confirmedAt ?? null,
    documents: sensitive ? [] : (p.documents ?? []).filter((d) => d.shareable).map((d) => ({ id: d.id, name: d.name, uploadedAt: d.uploadedAt })),
  };
}
