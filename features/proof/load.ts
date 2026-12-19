import { fundraiserName } from "@/features/auth";
import { getPayoutRunRepository } from "@/features/payout-runs/get-repository";
import { getRecipientRepository } from "@/features/recipients/get-repository";
import { getStore } from "@/lib/store";
import { createStoreProofLinkIndex, type ProofLinkIndex } from "./links";
import { toProofPayout, type ProofPayout } from "./proof";

export function getProofLinkIndex(): ProofLinkIndex {
  return createStoreProofLinkIndex(getStore());
}

export interface ProofView {
  fundraiser: string;
  runReference: string;
  createdAt: string;
  payouts: ProofPayout[];
}

/** US-14: everything the public proof page shows, already masked; null for an unknown link. */
export async function loadProof(token: string): Promise<ProofView | null> {
  if (!token) return null;
  const ref = await getProofLinkIndex().byToken(token);
  if (!ref) return null;
  const run = await getPayoutRunRepository(ref.fundraiserId).get(ref.runId);
  if (!run) return null;
  // Recipient flags are read now, so marking someone sensitive later also hides older runs.
  const recipients = new Map((await getRecipientRepository(ref.fundraiserId).list({ includeArchived: true })).map((r) => [r.id, r]));
  return {
    fundraiser: fundraiserName(ref.fundraiserId),
    runReference: run.reference,
    createdAt: run.createdAt,
    payouts: run.payouts.map((p) => toProofPayout(p, recipients.get(p.recipientId))).filter((p): p is ProofPayout => p !== null),
  };
}
