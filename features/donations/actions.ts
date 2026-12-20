"use server";

import { FUNDRAISERS, OC_FUNDRAISER_ID } from "@/features/auth/accounts";
import { getPotRepository } from "@/features/pot/get-repository";
import { parseEuroAmount } from "@/features/pot/ledger";
import { isAccountActive } from "@/features/review/get-repository";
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

  if (fundraiserId === OC_FUNDRAISER_ID || !FUNDRAISERS.some((f) => f.id === fundraiserId)) return refuse("unknown_fundraiser");
  if (getRefusedLiveKeyNames().length > 0) return refuse("not_test_mode");
  if (!(await isAccountActive(fundraiserId))) return refuse("account_inactive");
  const parsed = parseEuroAmount(amount);
  if (!parsed.ok) return refuse(parsed.problem);
  if (name.length > MAX_NAME) return refuse("name_too_long");

  const movement = await getPotRepository(fundraiserId).addDonation(parsed.cents, name, new Date());
  const token = await getDonationLinkIndex().issue({ fundraiserId, reference: movement.reference });
  return { status: "donated", reference: movement.reference, amountCents: movement.amountCents, token };
}
