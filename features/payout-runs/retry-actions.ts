"use server";

import { revalidatePath } from "next/cache";
import { getLocale } from "next-intl/server";
import { requireStaff } from "@/features/auth";
import { getPotRepository } from "@/features/pot/get-repository";
import { balanceCents } from "@/features/pot/ledger";
import { getRecipientRepository } from "@/features/recipients/get-repository";
import { getRestrictionCheck } from "@/features/restrictions/get-repository";
import { redirect } from "@/i18n/routing";
import { getPayoutRunRepository } from "./get-repository";
import { getProviderConnectionRepository } from "@/features/payment-settings/get-repository";
import { checkPath, parsePath, pathKey, routeRecipient } from "./route-plan";
import { reservedCents, retryPayout, type RetryOutcome } from "./run";

/**
 * US-09: staff who plan retry a failed or stuck payout, on the same route or another one its
 * recipient's details allow. It goes back to planned with the same reference; the next pay-out
 * of the run sends it. Refused while the recipient is unverified (changed details reset the
 * verification) or restricted: the pay-out would block the payout for good. A failed payout's money went back to the pot, so it must still be available.
 */
export async function retryPayoutAction(runId: string, payoutId: string, formData: FormData): Promise<void> {
  const locale = await getLocale();
  const staff = await requireStaff(locale, `/runs/${runId}`, "plan");
  const back = (notice: string) => redirect({ href: { pathname: `/runs/${runId}`, query: { notice } }, locale });
  const route = typeof formData.get("route") === "string" ? (formData.get("route") as string) : "";
  const runs = getPayoutRunRepository(staff.fundraiserId);
  const run = await runs.get(runId);
  const payout = run?.payouts.find((p) => p.id === payoutId);
  const recipient = payout ? await getRecipientRepository(staff.fundraiserId).get(payout.recipientId) : null;
  if (!payout || !recipient) return back("retry_not_possible");

  if ((await getRestrictionCheck(staff.fundraiserId))(recipient).length > 0) return back("retry_blocked");
  if (payout.state === "failed") {
    const available = balanceCents(await getPotRepository(staff.fundraiserId).movements()) - reservedCents(await runs.list());
    if (available < payout.amountCents) return back("retry_insufficient");
  }
  const checked = checkPath(parsePath(route), routeRecipient(recipient), await getProviderConnectionRepository(staff.fundraiserId).get());
  const plan = checked.status === "valid" ? checked.plan : null;
  let outcome: RetryOutcome = { ok: false, reason: "not_found" };
  await runs.updateRun(runId, (r) => {
    outcome = retryPayout(r, payoutId, plan, { id: staff.accountId, name: staff.name }, new Date());
    return outcome.ok ? outcome.run : null;
  });
  revalidatePath("/[locale]/(cockpit)", "layout");
  const done = outcome as RetryOutcome;
  if (!done.ok) return back(done.reason === "route_not_available" ? "route_not_available" : "retry_not_possible");
  return back(pathKey(done.payout) === pathKey(payout) || payout.route === done.payout.route && !payout.walletId ? "retried" : "moved");
}
