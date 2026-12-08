"use server";

import { revalidatePath } from "next/cache";
import { getLocale } from "next-intl/server";
import { requireStaff } from "@/features/auth";
import { redirect } from "@/i18n/routing";
import { importRecipientsCsv } from "./csv";
import { getPayoutHistory, getRecipientRepository } from "./get-repository";
import { validateRecipient, type RawRecipient } from "./recipient";
import type { CsvImportState, RecipientFormState } from "./state";

/** Largest CSV accepted: 1 MB is far more than any recipient list of a small fundraiser. */
const MAX_CSV_BYTES = 1_000_000;

function text(formData: FormData, name: string): string {
  const value = formData.get(name);
  return typeof value === "string" ? value : "";
}

function rawRecipient(formData: FormData): RawRecipient {
  return {
    name: text(formData, "name"),
    country: text(formData, "country"),
    method: text(formData, "method"),
    iban: text(formData, "iban"),
    walletAddress: text(formData, "walletAddress"),
  };
}

function refresh() {
  revalidatePath("/[locale]/(cockpit)/recipients", "layout");
}

/** US-03: adds one recipient. */
export async function addRecipientAction(_previous: RecipientFormState, formData: FormData): Promise<RecipientFormState> {
  const staff = await requireStaff(await getLocale(), "/recipients");
  const values = rawRecipient(formData);
  const result = validateRecipient(values);
  if (!result.ok) return { status: "invalid", problems: result.problems, values };
  await getRecipientRepository(staff.fundraiserId).add([result.recipient], new Date());
  refresh();
  return { status: "saved", name: result.recipient.name };
}

/** US-03: edits a recipient; a change of bank or wallet details is logged with name and time. */
export async function updateRecipientAction(_previous: RecipientFormState, formData: FormData): Promise<RecipientFormState> {
  const id = text(formData, "id");
  const staff = await requireStaff(await getLocale(), `/recipients/${id}`);
  const values = rawRecipient(formData);
  const result = validateRecipient(values);
  if (!result.ok) return { status: "invalid", problems: result.problems, values };
  const saved = await getRecipientRepository(staff.fundraiserId).update(id, result.recipient, staff.accountId, new Date());
  if (!saved) return redirect({ href: "/recipients", locale: await getLocale() });
  refresh();
  return { status: "saved", name: saved.name };
}

/** US-03: removes a recipient; one with past payouts is archived instead, so reports keep them. */
export async function removeRecipientAction(formData: FormData): Promise<void> {
  const locale = await getLocale();
  const id = text(formData, "id");
  const staff = await requireStaff(locale, `/recipients/${id}`);
  const hasPastPayouts = await getPayoutHistory(staff.fundraiserId).hasPastPayouts(id);
  const result = await getRecipientRepository(staff.fundraiserId).remove(id, hasPastPayouts, new Date());
  refresh();
  redirect({ href: { pathname: "/recipients", query: result === "not_found" ? {} : { notice: result } }, locale });
}

/** US-03: imports a CSV; valid rows are saved, faulty rows are reported and nothing is saved for them. */
export async function importCsvAction(_previous: CsvImportState, formData: FormData): Promise<CsvImportState> {
  const staff = await requireStaff(await getLocale(), "/recipients");
  const file = formData.get("file");
  if (!(file instanceof File) || file.size === 0) return { status: "failed", problem: "file_missing" };
  if (file.size > MAX_CSV_BYTES) return { status: "failed", problem: "file_too_large" };

  const result = importRecipientsCsv(await file.text());
  if (!result.ok) return { status: "failed", problem: result.problem, missingColumns: result.missingColumns };
  await getRecipientRepository(staff.fundraiserId).add(
    result.valid.map((v) => v.recipient),
    new Date(),
  );
  refresh();
  return { status: "imported", imported: result.valid.length, errors: result.errors };
}
