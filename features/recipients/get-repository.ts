import { getStore } from "@/lib/store";
import { NO_PAYOUTS_YET, type PayoutHistory } from "./payout-history";
import { createStoreRecipientRepository, type RecipientRepository } from "./repository";

/** The recipient repository the app uses (server-side only). Swap the store here, nowhere else. */
export function getRecipientRepository(fundraiserId: string): RecipientRepository {
  return createStoreRecipientRepository(getStore(), fundraiserId);
}

/** Payout history for the archive-or-delete decision; replaced by the payout runs of US-04. */
export function getPayoutHistory(fundraiserId: string): PayoutHistory {
  void fundraiserId;
  return NO_PAYOUTS_YET;
}
