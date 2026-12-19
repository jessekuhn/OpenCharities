"use server";

import { revalidatePath } from "next/cache";
import { getLocale } from "next-intl/server";
import { requireStaff } from "@/features/auth";
import { getPayoutRunRepository } from "@/features/payout-runs/get-repository";
import { redirect } from "@/i18n/routing";
import { getProofLinkIndex } from "./load";

/** US-14: creates the run's donor proof link (staff who can plan). */
export async function createProofLinkAction(runId: string): Promise<void> {
  const locale = await getLocale();
  const staff = await requireStaff(locale, `/runs/${runId}`, "plan");
  const run = await getPayoutRunRepository(staff.fundraiserId).get(runId);
  if (!run) return redirect({ href: "/runs", locale });
  await getProofLinkIndex().linkFor({ fundraiserId: staff.fundraiserId, runId });
  revalidatePath("/[locale]/(cockpit)", "layout");
  return redirect({ href: `/runs/${runId}`, locale });
}
