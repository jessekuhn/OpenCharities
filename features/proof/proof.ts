import { proofKinds, type ProofKind } from "@/features/payout-runs/proofs";
import type { Payout } from "@/features/payout-runs/run";

/**
 * US-14: what a donor or anyone with a proof link may see of one payout.
 * Built field by field (never by copying the payout or recipient), so nothing
 * else can leak. US-17: no personal data for anyone: every recipient is shown by
 * recipient ID and country only, never by name or region.
 */
export interface ProofPayout {
  reference: string;
  /** Short recipient ID, e.g. "1a2b3c4d"; always shown. */
  recipientId: string;
  country: string;
  /** Sensitive recipients' documents are never shared (US-29). */
  sensitive: boolean;
  amountCents: number;
  state: "planned" | "paid_out" | "confirmed";
  paidOutAt: string | null;
  confirmedAt: string | null;
  /** US-29: documents marked shareable; always empty for sensitive recipients. */
  documents: { id: string; name: string; uploadedAt: string }[];
  /** US-17: how the payout is proven (transfer report, confirmation, document, phone check). */
  proofTypes: ProofKind[];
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
    country: recipient?.country ?? "",
    sensitive,
    amountCents: p.amountCents,
    // US-09: to donors a payout stuck at the provider is simply not paid out yet.
    state: p.state === "stuck" ? "planned" : p.state,
    paidOutAt: p.paidOutAt ?? null,
    confirmedAt: p.confirmedAt ?? null,
    documents: sensitive ? [] : (p.documents ?? []).filter((d) => d.shareable).map((d) => ({ id: d.id, name: d.name, uploadedAt: d.uploadedAt })),
    proofTypes: proofKinds(p),
  };
}
