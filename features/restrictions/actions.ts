"use server";

import { revalidatePath } from "next/cache";
import { getLocale } from "next-intl/server";
import { requireStaff } from "@/features/auth";
import { getRecipientRepository } from "@/features/recipients/get-repository";
import { isKnownCountry } from "@/features/recipients/recipient";
import { redirect } from "@/i18n/routing";
import { getRestrictionRepository } from "./get-repository";
import { validateEntry, type RawEntry } from "./lists";
import type { EntryFormState } from "./state";

function text(formData: FormData, name: string): string {
  const value = formData.get(name);
  return typeof value === "string" ? value : "";
}

/** US-05: adds an entry to the fundraiser's own restriction list (administrators). */
export async function addEntryAction(_previous: EntryFormState, formData: FormData): Promise<EntryFormState> {
  const staff = await requireStaff(await getLocale(), "/restrictions", "manage_restrictions");
  const values: RawEntry = {
    kind: text(formData, "kind"),
    country: text(formData, "country"),
    region: text(formData, "region"),
    name: text(formData, "name"),
    category: text(formData, "category"),
    reason: text(formData, "reason"),
  };
  const result = validateEntry(values, isKnownCountry);
  if (!result.ok) return { status: "invalid", problems: result.problems, values };
  await getRestrictionRepository(staff.fundraiserId).add(result.entry, staff.accountId, new Date());
  revalidatePath("/[locale]/(cockpit)", "layout");
  return { status: "saved" };
}

/** US-05: removes an own-list entry (administrators). */
export async function removeEntryAction(formData: FormData): Promise<void> {
  const locale = await getLocale();
  const staff = await requireStaff(locale, "/restrictions", "manage_restrictions");
  await getRestrictionRepository(staff.fundraiserId).remove(text(formData, "id"));
  revalidatePath("/[locale]/(cockpit)", "layout");
  redirect({ href: { pathname: "/restrictions", query: { notice: "removed" } }, locale });
}

/**
 * US-23: puts a recipient (name and country) on the organization's own list from
 * their page, so they are never paid again, even from old recipient lists.
 */
export async function restrictRecipientAction(formData: FormData): Promise<void> {
  const locale = await getLocale();
  const id = text(formData, "recipientId");
  const staff = await requireStaff(locale, `/recipients/${id}`, "manage_restrictions");
  const recipient = await getRecipientRepository(staff.fundraiserId).get(id);
  if (!recipient) return redirect({ href: "/recipients", locale });
  const result = validateEntry(
    { kind: "name", name: recipient.name, country: recipient.country, category: text(formData, "category"), reason: text(formData, "reason") },
    isKnownCountry,
  );
  if (!result.ok) return redirect({ href: { pathname: `/recipients/${id}`, query: { notice: "category_missing" } }, locale });
  await getRestrictionRepository(staff.fundraiserId).add(result.entry, staff.accountId, new Date());
  revalidatePath("/[locale]/(cockpit)", "layout");
  return redirect({ href: { pathname: `/recipients/${id}`, query: { notice: "restricted" } }, locale });
}
