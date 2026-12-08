"use server";

import { revalidatePath } from "next/cache";
import { getLocale } from "next-intl/server";
import { requireStaff } from "@/features/auth";
import { getPotRepository } from "@/features/pot/get-repository";
import { balanceCents, parseEuroAmount } from "@/features/pot/ledger";
import { getRecipientRepository } from "@/features/recipients/get-repository";
import { redirect } from "@/i18n/routing";
import { getRefusedLiveKeyNames } from "@/lib/config";
import { getPayoutRunRepository } from "./get-repository";
import type { CreateRunState } from "./state";

/**
 * US-04: one action plans all payouts. Takes the chosen recipients and an amount
 * each, checks the pot (balance minus what other runs reserved) and stores the run
 * with every payout "planned". Moves no money; refuses while a live key is set (US-18).
 */
export async function createRunAction(_previous: CreateRunState, formData: FormData): Promise<CreateRunState> {
  const locale = await getLocale();
  const staff = await requireStaff(locale, "/runs");
  const typed = formData.get("amount");
  const amount = typeof typed === "string" ? typed : "";
  // Sent back with every refusal, so the form keeps the user's selection.
  const recipientIds = [...new Set(formData.getAll("recipientId").filter((v): v is string => typeof v === "string"))];

  if (getRefusedLiveKeyNames().length > 0) return { status: "refused", problem: "not_test_mode", amount, recipientIds };
  const parsed = parseEuroAmount(amount);
  if (!parsed.ok) return { status: "refused", problem: parsed.problem, amount, recipientIds };

  // Only active recipients of this fundraiser can be planned; anything else in the form is refused.
  const chosen = new Set(recipientIds);
  const active = await getRecipientRepository(staff.fundraiserId).list();
  const recipients = active.filter((r) => chosen.has(r.id));
  if (recipients.length !== chosen.size) return { status: "refused", problem: "recipient_unknown", amount, recipientIds };

  const balance = balanceCents(await getPotRepository(staff.fundraiserId).movements());
  const result = await getPayoutRunRepository(staff.fundraiserId).create(recipients, parsed.cents, balance, staff.accountId, new Date());
  if (!result.ok) return { status: "refused", problem: result.refusal.reason, amount, recipientIds, detail: result.refusal };

  revalidatePath("/[locale]/(cockpit)", "layout");
  return redirect({ href: `/runs/${result.run.id}`, locale });
}
