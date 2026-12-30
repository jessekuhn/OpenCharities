"use server";

import { revalidatePath } from "next/cache";
import { getLocale } from "next-intl/server";
import { requireStaff } from "@/features/auth";
import { redirect } from "@/i18n/routing";
import { importRecipientsCsv } from "./csv";
import { findDuplicates } from "./duplicates";
import { getPayoutHistory, getRecipientRepository } from "./get-repository";
import { payoutMethods, validateRecipient, type RawRecipient } from "./recipient";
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
    region: text(formData, "region"),
    sensitive: text(formData, "sensitive"),
    method: text(formData, "method"),
    iban: text(formData, "iban"),
    walletAddress: text(formData, "walletAddress"),
    mobileMoney: text(formData, "mobileMoney"),
  };
}

function refresh() {
  revalidatePath("/[locale]/(cockpit)/recipients", "layout");
}

/** US-03: adds one recipient. */
export async function addRecipientAction(_previous: RecipientFormState, formData: FormData): Promise<RecipientFormState> {
  const staff = await requireStaff(await getLocale(), "/recipients", "plan");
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
  const staff = await requireStaff(await getLocale(), `/recipients/${id}`, "plan");
  const values = rawRecipient(formData);
  const result = validateRecipient(values);
  if (!result.ok) return { status: "invalid", problems: result.problems, values };
  const repository = getRecipientRepository(staff.fundraiserId);
  // Adding a second detail must not switch the default the recipient had before.
  const before = await repository.get(id);
  const method = before && payoutMethods(result.recipient).includes(before.method) ? before.method : result.recipient.method;
  const saved = await repository.update(id, { ...result.recipient, method }, staff.accountId, new Date());
  if (!saved) return redirect({ href: "/recipients", locale: await getLocale() });
  refresh();
  return { status: "saved", name: saved.name };
}

/** US-05: marks a recipient as verified (approvers and administrators), logged with name and time on the recipient. */
export async function verifyRecipientAction(formData: FormData): Promise<void> {
  const locale = await getLocale();
  const id = text(formData, "id");
  const back = text(formData, "back") === "edit" ? `/recipients/${id}` : "/recipients";
  const staff = await requireStaff(locale, back, "verify_recipients");
  const found = await getRecipientRepository(staff.fundraiserId).verify(id, staff.accountId, new Date());
  refresh();
  redirect({ href: { pathname: back, query: found ? { notice: "verified" } : {} }, locale });
}

/** US-03: removes a recipient; one with past payouts is archived instead, so reports keep them. */
export async function removeRecipientAction(formData: FormData): Promise<void> {
  const locale = await getLocale();
  const id = text(formData, "id");
  const staff = await requireStaff(locale, `/recipients/${id}`, "plan");
  const hasPastPayouts = await getPayoutHistory(staff.fundraiserId).hasPastPayouts(id);
  const result = await getRecipientRepository(staff.fundraiserId).remove(id, hasPastPayouts, new Date());
  refresh();
  redirect({ href: { pathname: "/recipients", query: result === "not_found" ? {} : { notice: result } }, locale });
}

/**
 * US-03: imports a CSV; valid rows are saved, faulty rows are reported and nothing is saved for them.
 * When rows look like recipients already in the list (or repeat within the file), nothing is saved
 * at first: the user confirms to import only the new rows, all rows, or cancels. The confirmation
 * sends the file text back and everything is checked again on the server.
 */
export async function importCsvAction(_previous: CsvImportState, formData: FormData): Promise<CsvImportState> {
  const staff = await requireStaff(await getLocale(), "/recipients", "plan");
  const intent = text(formData, "intent") || "upload";
  if (intent === "cancel") return { status: "idle" };

  let csvText: string;
  if (intent === "upload") {
    const file = formData.get("file");
    if (!(file instanceof File) || file.size === 0) return { status: "failed", problem: "file_missing" };
    if (file.size > MAX_CSV_BYTES) return { status: "failed", problem: "file_too_large" };
    csvText = await file.text();
  } else {
    csvText = text(formData, "csvText");
    if (csvText.length > MAX_CSV_BYTES) return { status: "failed", problem: "file_too_large" };
  }

  const result = importRecipientsCsv(csvText);
  if (!result.ok) return { status: "failed", problem: result.problem, missingColumns: result.missingColumns };
  const repository = getRecipientRepository(staff.fundraiserId);
  const duplicates = findDuplicates(result.valid, await repository.list());

  if (intent === "upload" && duplicates.length > 0) {
    return { status: "confirm", csvText, newCount: result.valid.length - duplicates.length, duplicates, errors: result.errors };
  }
  const duplicateRows = new Set(duplicates.map((d) => d.row));
  const rows = intent === "import_new" ? result.valid.filter((v) => !duplicateRows.has(v.row)) : result.valid;
  if (rows.length > 0) await repository.add(rows.map((v) => v.recipient), new Date());
  refresh();
  return { status: "imported", imported: rows.length, skipped: result.valid.length - rows.length, errors: result.errors };
}
