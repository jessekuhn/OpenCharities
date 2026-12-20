"use server";

import { revalidatePath } from "next/cache";
import { getLocale } from "next-intl/server";
import { requireStaff } from "@/features/auth";
import { redirect } from "@/i18n/routing";
import { getRefusedLiveKeyNames } from "@/lib/config";
import { storeDocument } from "./documents";
import { getPayoutRunRepository } from "./get-repository";
import { addDocument, recordPhoneCheck, simulateDaysPassing } from "./proof-changes";

/** US-27: staff who pay out record how arrival is proven (document upload, phone sample check). */
async function back(runId: string, notice: string) {
  revalidatePath("/[locale]/(cockpit)", "layout");
  return redirect({ href: { pathname: `/runs/${runId}`, query: { notice } }, locale: await getLocale() });
}

export async function uploadDocumentAction(runId: string, payoutId: string, formData: FormData): Promise<void> {
  const staff = await requireStaff(await getLocale(), `/runs/${runId}`, "pay_out");
  const file = formData.get("document");
  if (!(file instanceof File) || file.size === 0) return back(runId, "document_missing");
  const stored = await storeDocument(staff.fundraiserId, { name: file.name, bytes: new Uint8Array(await file.arrayBuffer()) }, staff.name, new Date());
  if (!stored.ok) return back(runId, stored.problem);
  const run = await getPayoutRunRepository(staff.fundraiserId).updateRun(runId, (r) => addDocument(r, payoutId, stored.doc));
  return back(runId, run ? "document_added" : "proof_not_possible");
}

export async function recordPhoneCheckAction(runId: string, payoutId: string, formData: FormData): Promise<void> {
  const staff = await requireStaff(await getLocale(), `/runs/${runId}`, "pay_out");
  const note = (typeof formData.get("note") === "string" ? (formData.get("note") as string) : "").trim().slice(0, 300);
  if (!note) return back(runId, "phone_note_missing");
  const run = await getPayoutRunRepository(staff.fundraiserId).updateRun(runId, (r) => recordPhoneCheck(r, payoutId, { at: new Date().toISOString(), byName: staff.name, note }));
  return back(runId, run ? "phone_recorded" : "proof_not_possible");
}

/** Test mode only: lets testers see the 14-day flag without waiting. Refused while a live key is set (US-18). */
export async function simulateDaysAction(runId: string): Promise<void> {
  const staff = await requireStaff(await getLocale(), `/runs/${runId}`, "pay_out");
  if (getRefusedLiveKeyNames().length > 0) return back(runId, "not_test_mode");
  await getPayoutRunRepository(staff.fundraiserId).updateRun(runId, (r) => simulateDaysPassing(r, 15));
  return back(runId, "days_simulated");
}
