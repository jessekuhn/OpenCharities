"use server";

import { revalidatePath } from "next/cache";
import { getLocale } from "next-intl/server";
import { requireStaff } from "@/features/auth";
import { getProviderConnectionRepository } from "@/features/payment-settings/get-repository";
import { mainAccount } from "@/features/payment-settings/providers";
import { isAccountActive } from "@/features/review/get-repository";
import { getRefusedLiveKeyNames } from "@/lib/config";
import { getPotRepository } from "./get-repository";
import { parseEuroAmount } from "./ledger";
import type { TopUpState } from "./state";

/**
 * US-02: funds the signed-in staff member's pot with a simulated top-up.
 * Confirms test mode first (US-18): while a live key sits in the environment, no money moves, not even simulated.
 */
export async function topUpAction(_previous: TopUpState, formData: FormData): Promise<TopUpState> {
  const staff = await requireStaff(await getLocale(), "/pot", "plan");
  const typed = formData.get("amount");
  const amount = typeof typed === "string" ? typed : "";

  if (getRefusedLiveKeyNames().length > 0) return { status: "refused", problem: "not_test_mode", amount };
  // US-19: an inactive account cannot fund its pot.
  if (!(await isAccountActive(staff.fundraiserId))) return { status: "refused", problem: "account_inactive", amount };
  // Money needs an account to land in: the main one.
  const account = mainAccount(await getProviderConnectionRepository(staff.fundraiserId).get());
  if (!account) return { status: "refused", problem: "not_connected", amount };
  const parsed = parseEuroAmount(amount);
  if (!parsed.ok) return { status: "refused", problem: parsed.problem, amount };

  const movement = await getPotRepository(staff.fundraiserId).addTopUp(parsed.cents, staff.accountId, new Date(), account.id);
  revalidatePath("/[locale]/(cockpit)/pot", "page");
  return { status: "added", reference: movement.reference, amountCents: movement.amountCents };
}
