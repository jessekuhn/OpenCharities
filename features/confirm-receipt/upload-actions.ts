"use server";

import { getLocale } from "next-intl/server";
import { storeDocument } from "@/features/payout-runs/documents";
import { getPayoutRunRepository } from "@/features/payout-runs/get-repository";
import { addDocument } from "@/features/payout-runs/proof-changes";
import { getRecipientRepository } from "@/features/recipients/get-repository";
import { redirect } from "@/i18n/routing";
import { locate } from "./confirm";

/*
 * US-29: public on purpose. The recipient organization has no account; the
 * secret payout link is its proof (as for confirming, US-13). Listed in
 * PUBLIC_ACTION_FILES. Files are checked by content and size, at most 10 per payout.
 */
export async function uploadReceiptDocumentAction(token: string, formData: FormData): Promise<void> {
  const locale = await getLocale();
  const back = (notice: string) => redirect({ href: { pathname: `/confirm/${token}`, query: { notice } }, locale });
  const ref = await locate({ kind: "token", value: token });
  if (!ref) return back("not_found");
  const runs = getPayoutRunRepository(ref.fundraiserId);
  const payout = (await runs.get(ref.runId))?.payouts.find((p) => p.id === ref.payoutId && p.confirmToken === token);
  if (!payout || (payout.state !== "paid_out" && payout.state !== "confirmed")) return back("not_found");

  const file = formData.get("document");
  if (!(file instanceof File) || file.size === 0) return back("document_missing");
  const name = (typeof formData.get("uploader") === "string" ? (formData.get("uploader") as string) : "").trim().replace(/\s+/g, " ").slice(0, 80);
  const recipient = await getRecipientRepository(ref.fundraiserId).get(payout.recipientId);
  const sensitive = !recipient || recipient.sensitive === true;
  const shareable = formData.get("shareable") === "on" && !sensitive;

  const stored = await storeDocument(ref.fundraiserId, { name: file.name, bytes: new Uint8Array(await file.arrayBuffer()) }, name || "Recipient", new Date(), {
    uploadedBy: "recipient",
    shareable,
  });
  if (!stored.ok) return back(stored.problem);
  const run = await runs.updateRun(ref.runId, (r) => addDocument(r, ref.payoutId, stored.doc));
  return back(run ? "uploaded" : "too_many");
}
