"use server";

import { revalidatePath } from "next/cache";
import { getLocale } from "next-intl/server";
import { requireOcAdmin } from "@/features/auth";
import { redirect } from "@/i18n/routing";
import type { DecisionAction } from "./cases";
import { getReviewRepository } from "./get-repository";

const ACTIONS: readonly DecisionAction[] = ["contacted", "resubmission_requested", "activated", "published", "closed"];

function text(formData: FormData, name: string): string {
  const value = formData.get(name);
  return typeof value === "string" ? value : "";
}

/** US-19: one decision on a case (OC admins only), stored with name and time. */
export async function decideAction(formData: FormData): Promise<void> {
  const locale = await getLocale();
  const fundraiserId = text(formData, "fundraiserId");
  const path = `/review/${fundraiserId}`;
  const admin = await requireOcAdmin(locale, path);
  const action = text(formData, "action") as DecisionAction;
  if (!ACTIONS.includes(action)) return redirect({ href: { pathname: path, query: { notice: "unknown_action" } }, locale });
  const result = await getReviewRepository().decide(fundraiserId, { action, note: text(formData, "note") }, { id: admin.accountId, name: admin.name }, new Date());
  revalidatePath("/[locale]/(cockpit)", "layout");
  if (!result.ok && result.refusal === "not_found") return redirect({ href: "/review", locale });
  return redirect({ href: { pathname: path, query: { notice: result.ok ? action : result.refusal } }, locale });
}
