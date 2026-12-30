"use server";

import { revalidatePath } from "next/cache";
import { getLocale } from "next-intl/server";
import { requireStaff } from "@/features/auth";
import { getRecipientRepository } from "@/features/recipients/get-repository";
import { redirect } from "@/i18n/routing";
import { getPayoutRunRepository } from "./get-repository";
import { availableRoutes, chooseRoutes } from "./run";

/**
 * US-26: staff who plan choose the routes of a run's planned payouts, all with one save.
 * Fields are named "route:<payout id>"; each choice must be possible for its recipient.
 */
export async function saveRoutesAction(runId: string, formData: FormData): Promise<void> {
  const locale = await getLocale();
  const staff = await requireStaff(locale, `/runs/${runId}`, "plan");
  const choices = new Map([...formData.entries()].flatMap(([k, v]) => (k.startsWith("route:") && typeof v === "string" ? [[k.slice("route:".length), v] as const] : [])));
  const recipients = new Map((await getRecipientRepository(staff.fundraiserId).list()).map((r) => [r.id, r]));
  const allowedFor = (recipientId: string) => {
    const recipient = recipients.get(recipientId);
    return recipient ? availableRoutes(recipient) : [];
  };
  let result = { changed: 0, refused: 0 };
  await getPayoutRunRepository(staff.fundraiserId).updateRun(runId, (run) => {
    const { run: next, changed, refused } = chooseRoutes(run, choices, allowedFor);
    result = { changed, refused };
    return changed > 0 ? next : null;
  });
  revalidatePath("/[locale]/(cockpit)", "layout");
  const notice = result.refused > 0 ? "routes_some_refused" : result.changed > 0 ? "route_changed" : "routes_unchanged";
  return redirect({ href: { pathname: `/runs/${runId}`, query: { notice } }, locale });
}
