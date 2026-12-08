import { getPayoutRunRepository } from "@/features/payout-runs/get-repository";
import { getStore } from "@/lib/store";
import type { PayoutHistory } from "./payout-history";
import { createStoreRecipientRepository, type RecipientRepository } from "./repository";

/** The recipient repository the app uses (server-side only). Swap the store here, nowhere else. */
export function getRecipientRepository(fundraiserId: string): RecipientRepository {
  return createStoreRecipientRepository(getStore(), fundraiserId);
}

/**
 * Payout history for the archive-or-delete decision (US-03): a recipient who is
 * part of any payout run (US-04) is archived, so runs and reports keep them.
 */
export function getPayoutHistory(fundraiserId: string): PayoutHistory {
  const runs = getPayoutRunRepository(fundraiserId);
  return { hasPastPayouts: (recipientId) => runs.hasPayoutsFor(recipientId) };
}
