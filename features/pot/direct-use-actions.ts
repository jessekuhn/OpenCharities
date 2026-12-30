"use server";

import { revalidatePath } from "next/cache";
import { getLocale } from "next-intl/server";
import { requireStaff } from "@/features/auth";
import { storeDocument } from "@/features/payout-runs/documents";
import { getPayoutRunRepository } from "@/features/payout-runs/get-repository";
import { reservedCents } from "@/features/payout-runs/run";
import { loadAccounts } from "@/features/payment-settings/accounts";
import { isAccountActive } from "@/features/review/get-repository";
import { redirect } from "@/i18n/routing";
import { getRefusedLiveKeyNames } from "@/lib/config";
import { getPotRepository } from "./get-repository";
import { assignAccounts } from "./accounts";
import { balanceCents, parseDirectUse, type Receipt } from "./ledger";

const text = (formData: FormData, name: string) => {
  const v = formData.get(name);
  return typeof v === "string" ? v : "";
};

async function back(notice: string, reference?: string) {
  revalidatePath("/[locale]/(cockpit)", "layout");
  return redirect({ href: { pathname: "/pot", query: { notice, ...(reference ? { ref: reference } : {}) } }, locale: await getLocale() });
}

/** Stores an attached receipt like a payout document (content check, 5 MB, SHA-256). */
async function receiptFrom(fundraiserId: string, byName: string, file: FormDataEntryValue | null) {
  if (!(file instanceof File) || file.size === 0) return { ok: true as const, receipt: undefined };
  const stored = await storeDocument(fundraiserId, { name: file.name, bytes: new Uint8Array(await file.arrayBuffer()) }, byName, new Date());
  if (!stored.ok) return stored;
  const { id, name, type, size, sha256, uploadedAt, uploadedByName } = stored.doc;
  return { ok: true as const, receipt: { id, name, type, size, sha256, uploadedAt, uploadedByName } satisfies Receipt };
}

/** US-25: money the fundraiser spent itself leaves the pot with a USE- reference; the receipt is optional. */
export async function recordDirectUseAction(formData: FormData): Promise<void> {
  const staff = await requireStaff(await getLocale(), "/pot", "pay_out");
  if (getRefusedLiveKeyNames().length > 0) return back("not_test_mode");
  if (!(await isAccountActive(staff.fundraiserId))) return back("account_inactive");
  const now = new Date();
  const parsed = parseDirectUse(
    { amount: text(formData, "amount"), category: text(formData, "category"), usedOn: text(formData, "usedOn"), note: text(formData, "note") },
    now.toISOString().slice(0, 10),
  );
  if (!parsed.ok) return back(parsed.problems[0]);
  const file = await receiptFrom(staff.fundraiserId, staff.name, formData.get("receipt"));
  if (!file.ok) return back(file.problem);
  const reserved = reservedCents(await getPayoutRunRepository(staff.fundraiserId).list());
  const use = file.receipt ? { ...parsed.use, receipt: file.receipt } : parsed.use;
  const { balances, order } = await loadAccounts(staff.fundraiserId);
  const from = assignAccounts([{ amountCents: parsed.cents }], balances, order).assigned[0];
  if (!from) return back(order.length === 0 ? "not_connected" : "above_account");
  const added = await getPotRepository(staff.fundraiserId).addDirectUse(parsed.cents, use, staff.accountId, now, (m) => balanceCents(m) - reserved, from.accountId);
  if (!added) return back("above_available");
  return back(file.receipt ? "recorded" : "recorded_no_receipt", added.reference);
}

/** US-25: attaches the receipt to a direct use recorded without one. */
export async function attachReceiptAction(reference: string, formData: FormData): Promise<void> {
  const staff = await requireStaff(await getLocale(), "/pot", "pay_out");
  const file = await receiptFrom(staff.fundraiserId, staff.name, formData.get("receipt"));
  if (!file.ok) return back(file.problem);
  if (!file.receipt) return back("document_missing");
  const changed = await getPotRepository(staff.fundraiserId).attachReceipt(reference, file.receipt);
  return back(changed ? "receipt_added" : "not_found", reference);
}
