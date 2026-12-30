"use server";

import { isFundraiser } from "@/features/auth/accounts";
import { getProviderConnectionRepository } from "@/features/payment-settings/get-repository";
import { mainAccount } from "@/features/payment-settings/providers";
import { getPotRepository } from "@/features/pot/get-repository";
import { parseEuroAmount } from "@/features/pot/ledger";
import { getReviewRepository, isAccountActive } from "@/features/review/get-repository";
import { getRefusedLiveKeyNames } from "@/lib/config";
import { getDonationLinkIndex } from "./load";
import type { DonateState } from "./state";

const MAX_NAME = 80;

/**
 * US-15: public on purpose (donors have no account). Records a simulated
 * donation in the fundraiser's pot and issues the donor's private link.
 * Refused while a live key is set (US-18) and for inactive accounts (US-19).
 */
export async function donateAction(fundraiserId: string, _previous: DonateState, formData: FormData): Promise<DonateState> {
  const amount = typeof formData.get("amount") === "string" ? (formData.get("amount") as string) : "";
  const name = typeof formData.get("name") === "string" ? (formData.get("name") as string).trim().replace(/\s+/g, " ") : "";
  const refuse = (problem: Extract<DonateState, { status: "refused" }>["problem"]): DonateState => ({ status: "refused", problem, amount, name });

  if (!isFundraiser(fundraiserId)) return refuse("unknown_fundraiser");
  // US-21: a project started by an individual takes donations only once OC has published it.
  if (!(await getReviewRepository().isPublished(fundraiserId))) return refuse("not_published");
  if (getRefusedLiveKeyNames().length > 0) return refuse("not_test_mode");
  if (!(await isAccountActive(fundraiserId))) return refuse("account_inactive");
  // A donation is paid straight into the organization's main account; without one it cannot arrive.
  const account = mainAccount(await getProviderConnectionRepository(fundraiserId).get());
  if (!account) return refuse("not_connected");
  const parsed = parseEuroAmount(amount);
  if (!parsed.ok) return refuse(parsed.problem);
  if (name.length > MAX_NAME) return refuse("name_too_long");

  const movement = await getPotRepository(fundraiserId).addDonation(parsed.cents, name, new Date(), account.id);
  const token = await getDonationLinkIndex().issue({ fundraiserId, reference: movement.reference });
  return { status: "donated", reference: movement.reference, amountCents: movement.amountCents, token };
}
