"use server";

import { revalidatePath } from "next/cache";
import { getLocale } from "next-intl/server";
import { requireStaff } from "@/features/auth";
import type { SimulatedVerification } from "@/features/review/cases";
import { getReviewRepository } from "@/features/review/get-repository";
import { redirect } from "@/i18n/routing";
import { getRefusedLiveKeyNames } from "@/lib/config";

const STATUSES: readonly SimulatedVerification[] = ["approved", "review", "rejected"];

/** Sends a rejected account (or a held one OC asked to resubmit) to the provider again. Administrators only. */
export async function resubmitAction(): Promise<void> {
  const locale = await getLocale();
  const staff = await requireStaff(locale, "/overview", "manage_team");
  const done = getRefusedLiveKeyNames().length === 0 ? await getReviewRepository().resubmit(staff.fundraiserId, new Date()) : null;
  revalidatePath("/[locale]/(cockpit)", "layout");
  redirect({ href: { pathname: "/overview", query: { notice: done ? "resubmitted" : "resubmit_refused" } }, locale });
}

/** US-21 (test mode): the payment provider's answer to this workspace's registration. Administrators only. */
export async function simulateVerificationAction(formData: FormData): Promise<void> {
  const locale = await getLocale();
  const staff = await requireStaff(locale, "/overview", "manage_team");
  const status = STATUSES.find((s) => s === formData.get("status"));
  const done = status && getRefusedLiveKeyNames().length === 0 ? await getReviewRepository().verify(staff.fundraiserId, status, new Date()) : null;
  revalidatePath("/[locale]/(cockpit)", "layout");
  redirect({ href: { pathname: "/overview", query: { notice: done ? `verified_${done.provider.status}` : "verify_refused" } }, locale });
}
