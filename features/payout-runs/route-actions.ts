"use server";

import { revalidatePath } from "next/cache";
import { getLocale } from "next-intl/server";
import { requireStaff } from "@/features/auth";
import { getRecipientRepository } from "@/features/recipients/get-repository";
import { redirect } from "@/i18n/routing";
import { getPayoutRunRepository } from "./get-repository";
import { availableRoutes, chooseRoute, type ChooseRouteOutcome } from "./run";

/** US-26: staff who plan choose the route of a planned payout among those its recipient's details allow. */
export async function chooseRouteAction(runId: string, payoutId: string, formData: FormData): Promise<void> {
  const locale = await getLocale();
  const staff = await requireStaff(locale, `/runs/${runId}`, "plan");
  const route = formData.get("route");
  const runs = getPayoutRunRepository(staff.fundraiserId);
  const recipients = getRecipientRepository(staff.fundraiserId);
  let outcome: ChooseRouteOutcome = { ok: false, reason: "not_found" };
  const run = await runs.get(runId);
  const payout = run?.payouts.find((p) => p.id === payoutId);
  const recipient = payout ? await recipients.get(payout.recipientId) : null;
  if (recipient) {
    await runs.updateRun(runId, (r) => {
      outcome = chooseRoute(r, payoutId, typeof route === "string" ? route : "", availableRoutes(recipient));
      return outcome.ok ? outcome.run : null;
    });
  }
  revalidatePath("/[locale]/(cockpit)", "layout");
  const notice = outcome.ok ? "route_changed" : outcome.reason === "not_planned" ? "route_locked" : "route_not_available";
  return redirect({ href: { pathname: `/runs/${runId}`, query: { notice } }, locale });
}
