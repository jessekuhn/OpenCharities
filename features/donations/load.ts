import { fundraiserName } from "@/features/auth";
import { getPayoutRunRepository } from "@/features/payout-runs/get-repository";
import { getPotRepository } from "@/features/pot/get-repository";
import { getProofLinkIndex } from "@/features/proof/load";
import { getStore } from "@/lib/store";
import { createStoreDonationLinkIndex, type DonationLinkIndex } from "./links";
import { traceDonation, type DonationTrace } from "./trace";

export function getDonationLinkIndex(): DonationLinkIndex {
  return createStoreDonationLinkIndex(getStore());
}

/** US-15: what the donor's page shows, already reduced to IDs and states; null for an unknown link. */
export async function loadDonation(token: string): Promise<(DonationTrace & { fundraiser: string; proofLinks: Record<string, string> }) | null> {
  if (!token) return null;
  const ref = await getDonationLinkIndex().byToken(token);
  if (!ref) return null;
  const [movements, runs] = await Promise.all([getPotRepository(ref.fundraiserId).movements(), getPayoutRunRepository(ref.fundraiserId).list()]);
  const trace = traceDonation(ref.reference, movements, runs);
  if (!trace) return null;
  // US-17: each paid-out run the gift went to has a public proof link the donor can share (made once, same link every time).
  const proofLinks: Record<string, string> = {};
  const index = getProofLinkIndex();
  for (const run of runs) {
    if (!trace.payouts.some((p) => p.runReference === run.reference)) continue;
    if (!run.payouts.some((p) => p.state === "paid_out" || p.state === "confirmed")) continue;
    proofLinks[run.reference] = await index.linkFor({ fundraiserId: ref.fundraiserId, runId: run.id });
  }
  return { ...trace, fundraiser: fundraiserName(ref.fundraiserId), proofLinks };
}
