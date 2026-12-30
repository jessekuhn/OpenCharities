"use server";

import { revalidatePath } from "next/cache";
import { getLocale } from "next-intl/server";
import { requireStaff } from "@/features/auth";
import { getProviderConnectionRepository } from "@/features/payment-settings/get-repository";
import { getRecipientRepository } from "@/features/recipients/get-repository";
import { redirect } from "@/i18n/routing";
import { getPayoutRunRepository } from "./get-repository";
import { checkPath, parsePath, routeRecipient, type RoutePlan } from "./route-plan";
import { choosePlans } from "./run";

/** Checks every chosen route again on the server and saves those that work for their recipient. */
async function save(fundraiserId: string, runId: string, choices: ReadonlyMap<string, string>) {
  const [connections, all] = await Promise.all([getProviderConnectionRepository(fundraiserId).get(), getRecipientRepository(fundraiserId).list()]);
  const recipients = new Map(all.map((r) => [r.id, r]));
  let result = { changed: 0, refused: 0 };
  await getPayoutRunRepository(fundraiserId).updateRun(runId, (run) => {
    const plans = new Map<string, RoutePlan | null>();
    for (const [payoutId, path] of choices) {
      const recipient = recipients.get(run.payouts.find((p) => p.id === payoutId)?.recipientId ?? "");
      const check = recipient ? checkPath(parsePath(path), routeRecipient(recipient), connections) : null;
      plans.set(payoutId, check?.status === "valid" ? check.plan : null);
    }
    const { run: next, changed, refused } = choosePlans(run, plans);
    result = { changed, refused };
    return changed > 0 ? next : null;
  });
  revalidatePath("/[locale]/(cockpit)", "layout");
  return result.refused > 0 ? "routes_some_refused" : result.changed > 0 ? "route_changed" : "routes_unchanged";
}

/**
 * US-26: staff who plan choose the routes of a run's planned payouts, all with one save.
 * Fields are named "route:<payout id>" and hold the steps, e.g. "account>wallet:bridge>to:wallet".
 */
export async function saveRoutesAction(runId: string, formData: FormData): Promise<void> {
  const locale = await getLocale();
  const staff = await requireStaff(locale, `/runs/${runId}`, "plan");
  const choices = new Map([...formData.entries()].flatMap(([k, v]) => (k.startsWith("route:") && typeof v === "string" && v ? [[k.slice("route:".length), v] as const] : [])));
  const notice = await save(staff.fundraiserId, runId, choices);
  return redirect({ href: { pathname: `/runs/${runId}`, query: { notice } }, locale });
}

/** The route builder: one route for all chosen payouts. */
export async function saveBuiltRouteAction(runId: string, formData: FormData): Promise<void> {
  const locale = await getLocale();
  const staff = await requireStaff(locale, `/runs/${runId}/routes`, "plan");
  const path = formData.get("path");
  const ids = formData.getAll("payoutId").filter((v): v is string => typeof v === "string");
  const notice = typeof path === "string" && ids.length > 0 ? await save(staff.fundraiserId, runId, new Map(ids.map((id) => [id, path]))) : "routes_unchanged";
  return redirect({ href: { pathname: `/runs/${runId}/routes`, query: { notice } }, locale });
}
