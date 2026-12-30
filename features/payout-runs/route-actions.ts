"use server";

import { revalidatePath } from "next/cache";
import { getLocale } from "next-intl/server";
import { requireStaff } from "@/features/auth";
import { getProviderConnectionRepository } from "@/features/payment-settings/get-repository";
import { getRecipientRepository } from "@/features/recipients/get-repository";
import { redirect } from "@/i18n/routing";
import { getPayoutRunRepository } from "./get-repository";
import { checkPath, completePlan, parsePath, pathOf, routeRecipient, withAccount, type RoutePlan } from "./route-plan";
import { choosePlans } from "./run";

/** What was chosen for a payout; a missing part keeps what is stored. An empty account means automatic. */
interface Choice {
  path?: string;
  account?: string;
}

/** Checks every chosen route and money account again on the server and saves those that work for their recipient. */
async function save(fundraiserId: string, runId: string, choices: ReadonlyMap<string, Choice>) {
  const [connections, all] = await Promise.all([getProviderConnectionRepository(fundraiserId).get(), getRecipientRepository(fundraiserId).list()]);
  const recipients = new Map(all.map((r) => [r.id, r]));
  let result = { changed: 0, refused: 0 };
  await getPayoutRunRepository(fundraiserId).updateRun(runId, (run) => {
    const plans = new Map<string, RoutePlan | null>();
    for (const [payoutId, { path, account }] of choices) {
      const payout = run.payouts.find((p) => p.id === payoutId);
      const recipient = recipients.get(payout?.recipientId ?? "");
      // Every row sends its account; a row without a route and with the same account was not touched.
      if (payout && path === undefined && account === (payout.accountId ?? "")) continue;
      const details = recipient ? routeRecipient(recipient) : null;
      const chosen = path !== undefined ? parsePath(path) : payout && details ? pathOf(completePlan(payout, details, connections)) : [];
      const check = details ? checkPath(account === undefined ? chosen : withAccount(chosen, account), details, connections) : null;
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
 * Fields are named "route:<payout id>" and hold the steps, e.g. "account>wallet:bridge>to:wallet";
 * "account:<payout id>" holds the money account to pay from, empty for automatic.
 */
export async function saveRoutesAction(runId: string, formData: FormData): Promise<void> {
  const locale = await getLocale();
  const staff = await requireStaff(locale, `/runs/${runId}`, "plan");
  const choices = new Map<string, Choice>();
  for (const [key, value] of formData.entries()) {
    const [field, payoutId] = key.split(":");
    if (typeof value !== "string" || !payoutId) continue;
    if (field === "route" && value) choices.set(payoutId, { ...choices.get(payoutId), path: value });
    if (field === "account") choices.set(payoutId, { ...choices.get(payoutId), account: value });
  }
  const notice = await save(staff.fundraiserId, runId, choices);
  return redirect({ href: { pathname: `/runs/${runId}`, query: { notice } }, locale });
}

/** The route builder: one route for all chosen payouts. */
export async function saveBuiltRouteAction(runId: string, formData: FormData): Promise<void> {
  const locale = await getLocale();
  const staff = await requireStaff(locale, `/runs/${runId}/routes`, "plan");
  const path = formData.get("path");
  const ids = formData.getAll("payoutId").filter((v): v is string => typeof v === "string");
  const notice = typeof path === "string" && ids.length > 0 ? await save(staff.fundraiserId, runId, new Map(ids.map((id) => [id, { path }]))) : "routes_unchanged";
  return redirect({ href: { pathname: `/runs/${runId}/routes`, query: { notice } }, locale });
}
