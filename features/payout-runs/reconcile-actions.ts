"use server";

import { randomInt } from "node:crypto";
import { revalidatePath } from "next/cache";
import { getLocale } from "next-intl/server";
import { requireStaff } from "@/features/auth";
import { redirect } from "@/i18n/routing";
import { getPayoutRunRepository } from "./get-repository";
import { recordPhoneCheck } from "./proof-changes";
import { CALL_OUTCOMES } from "./proofs";
import { drawSample, type SampleOutcome } from "./reconcile";

async function back(runId: string, notice: string) {
  revalidatePath("/[locale]/(cockpit)", "layout");
  return redirect({ href: { pathname: `/runs/${runId}/reconciliation`, query: { notice } }, locale: await getLocale() });
}

/** US-11: proposes a random sample of the sent payouts for phone checks (staff who pay out). */
export async function drawSampleAction(runId: string): Promise<void> {
  const staff = await requireStaff(await getLocale(), `/runs/${runId}/reconciliation`, "pay_out");
  let outcome: SampleOutcome = { ok: false, reason: "nothing_sent" };
  await getPayoutRunRepository(staff.fundraiserId).updateRun(runId, (r) => {
    outcome = drawSample(r, (n) => randomInt(n), staff.name, new Date());
    return outcome.ok ? outcome.run : null;
  });
  const done = outcome as SampleOutcome;
  return back(runId, done.ok ? "sample_drawn" : `sample_${done.reason}`);
}

/** US-11: records the result of one call, with name and time. Once per payout. */
export async function recordCallAction(runId: string, payoutId: string, formData: FormData): Promise<void> {
  const staff = await requireStaff(await getLocale(), `/runs/${runId}/reconciliation`, "pay_out");
  const outcome = CALL_OUTCOMES.find((o) => o === formData.get("outcome"));
  if (!outcome) return back(runId, "call_outcome_missing");
  const note = (typeof formData.get("note") === "string" ? (formData.get("note") as string) : "").trim().slice(0, 300);
  const run = await getPayoutRunRepository(staff.fundraiserId).updateRun(runId, (r) => recordPhoneCheck(r, payoutId, { at: new Date().toISOString(), byName: staff.name, note, outcome }));
  return back(runId, run ? "call_recorded" : "call_not_possible");
}
