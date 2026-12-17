"use server";

import { normalizeCode } from "@/features/payout-runs/run";
import { confirmReceipt } from "./confirm";
import type { ConfirmState } from "./state";

/*
 * US-13: public on purpose. Recipients have no account; the secret link token or
 * SMS code is their proof (see confirm.ts). Listed in PUBLIC_ACTION_FILES
 * (features/auth/guard.ts), so the US-01 guard test knows this is intended.
 */

export async function confirmByLinkAction(_previous: ConfirmState, formData: FormData): Promise<ConfirmState> {
  const token = formData.get("token");
  return confirmReceipt({ kind: "token", value: typeof token === "string" ? token : "" }, new Date());
}

export async function confirmByCodeAction(_previous: ConfirmState, formData: FormData): Promise<ConfirmState> {
  const typed = formData.get("code");
  const code = normalizeCode(typeof typed === "string" ? typed : "");
  if (code === "") return { status: "code_missing" };
  const result = await confirmReceipt({ kind: "code", value: code }, new Date());
  return result.status === "not_found" ? { status: "not_found", code: typeof typed === "string" ? typed : "" } : result;
}
