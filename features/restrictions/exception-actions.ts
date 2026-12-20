"use server";

import { revalidatePath } from "next/cache";
import { getLocale } from "next-intl/server";
import { requireOcAdmin } from "@/features/auth";
import { allFundraisers, OC_FUNDRAISER_ID } from "@/features/auth/accounts";
import { redirect } from "@/i18n/routing";
import { validateException } from "./exceptions";
import { getExceptionRepository } from "./get-repository";
import type { ExceptionFormState } from "./exception-state";

function text(formData: FormData, name: string): string {
  const value = formData.get(name);
  return typeof value === "string" ? value : "";
}

/** US-30: grants a named fundraiser an exception to one OC policy entry (OC admins only). */
export async function grantExceptionAction(_previous: ExceptionFormState, formData: FormData): Promise<ExceptionFormState> {
  const admin = await requireOcAdmin(await getLocale(), "/policy");
  const values = { entryId: text(formData, "entryId"), fundraiserId: text(formData, "fundraiserId"), reason: text(formData, "reason"), endsOn: text(formData, "endsOn") };
  const fundraisers = allFundraisers().map((f) => f.id).filter((id) => id !== OC_FUNDRAISER_ID);
  const result = validateException(values, fundraisers, new Date());
  if (!result.ok) return { status: "invalid", problems: result.problems, values };
  const granted = await getExceptionRepository().grant(result.value, { id: admin.accountId, name: admin.name }, new Date());
  revalidatePath("/[locale]/(cockpit)", "layout");
  return { status: "granted", id: granted.id };
}

/** US-30: ends an exception before its date (OC admins only). */
export async function endExceptionAction(formData: FormData): Promise<void> {
  const locale = await getLocale();
  const admin = await requireOcAdmin(locale, "/policy");
  await getExceptionRepository().end(text(formData, "id"), { name: admin.name }, new Date());
  revalidatePath("/[locale]/(cockpit)", "layout");
  redirect({ href: { pathname: "/policy", query: { notice: "ended" } }, locale });
}
