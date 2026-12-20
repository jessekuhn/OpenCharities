import { fundraiserName } from "@/features/auth";
import { getPayoutRunRepository } from "@/features/payout-runs/get-repository";
import { getPotRepository } from "@/features/pot/get-repository";
import { getStore } from "@/lib/store";
import { createStoreDonationLinkIndex, type DonationLinkIndex } from "./links";
import { traceDonation, type DonationTrace } from "./trace";

export function getDonationLinkIndex(): DonationLinkIndex {
  return createStoreDonationLinkIndex(getStore());
}

/** US-15: what the donor's page shows, already reduced to IDs and states; null for an unknown link. */
export async function loadDonation(token: string): Promise<(DonationTrace & { fundraiser: string }) | null> {
  if (!token) return null;
  const ref = await getDonationLinkIndex().byToken(token);
  if (!ref) return null;
  const [movements, runs] = await Promise.all([getPotRepository(ref.fundraiserId).movements(), getPayoutRunRepository(ref.fundraiserId).list()]);
  const trace = traceDonation(ref.reference, movements, runs);
  return trace ? { ...trace, fundraiser: fundraiserName(ref.fundraiserId) } : null;
}
