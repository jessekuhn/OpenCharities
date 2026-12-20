import { fundraiserName } from "@/features/auth";
import { getConfirmationIndex, getPayoutRunRepository } from "@/features/payout-runs/get-repository";
import type { PayoutRef } from "@/features/payout-runs/confirmations";
import type { Payout } from "@/features/payout-runs/run";
import type { ConfirmState, ReceiptView } from "./state";

/**
 * US-13, recipient side. No sign-in: the link token (128 random bits) or the
 * code from the simulated SMS is the recipient's proof. Only the payout's
 * reference, amount and fundraiser are shown, never other recipients' data.
 */
export type Secret = { kind: "token"; value: string } | { kind: "code"; value: string };

function matches(secret: Secret) {
  return (p: Payout) => (secret.kind === "token" ? p.confirmToken === secret.value : p.confirmCode === secret.value);
}

export async function locate(secret: Secret): Promise<PayoutRef | null> {
  if (secret.value === "") return null;
  const index = getConfirmationIndex();
  return secret.kind === "token" ? index.byToken(secret.value) : index.byCode(secret.value);
}

function view(ref: PayoutRef, p: Payout): ReceiptView {
  return { reference: p.reference, amountCents: p.amountCents, fundraiser: fundraiserName(ref.fundraiserId), confirmedAt: p.confirmedAt ?? "" };
}

/** The payout behind a link, for the page before the recipient confirms; null when unknown. */
export async function findReceipt(secret: Secret): Promise<{ payout: Payout; receipt: ReceiptView } | null> {
  const ref = await locate(secret);
  if (!ref) return null;
  const run = await getPayoutRunRepository(ref.fundraiserId).get(ref.runId);
  const payout = run?.payouts.find((p) => p.id === ref.payoutId && matches(secret)(p));
  return payout ? { payout, receipt: view(ref, payout) } : null;
}

/** The one step: confirms, or says politely that it was already confirmed. */
export async function confirmReceipt(secret: Secret, at: Date): Promise<ConfirmState> {
  const ref = await locate(secret);
  if (!ref) return { status: "not_found" };
  const outcome = await getPayoutRunRepository(ref.fundraiserId).confirm(ref.runId, ref.payoutId, matches(secret), at);
  if (!outcome || (!outcome.ok && outcome.reason === "not_paid_out")) return { status: "not_found" };
  return outcome.ok ? { status: "confirmed", receipt: view(ref, outcome.payout) } : { status: "already_confirmed", receipt: view(ref, outcome.payout) };
}
