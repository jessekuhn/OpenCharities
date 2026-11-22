"use server";

import { getCurrentUser } from "@/features/access";
import { approveNgo, getRunStore, NotAllowedError } from "@/features/payout-runs";
import { redirect } from "@/i18n/routing";

function text(formData: FormData, name: string): string {
  const value = formData.get(name);
  return typeof value === "string" ? value : "";
}

/** Records a named approval. Checks the session itself: server actions are reachable by direct POST. */
export async function approveNgoAction(formData: FormData): Promise<void> {
  const locale = text(formData, "locale") || "en";
  const ngoId = text(formData, "ngoId");
  let result;
  try {
    result = await approveNgo(ngoId, text(formData, "reviewerName"), await getCurrentUser(), { store: getRunStore(), now: new Date() });
  } catch (err) {
    if (err instanceof NotAllowedError) redirect({ href: { pathname: "/login", query: { next: `/onboarding/${ngoId}` } }, locale });
    throw err;
  }
  redirect({ href: { pathname: `/onboarding/${ngoId}`, query: { result: result.ok ? "approved" : result.reason } }, locale });
}
