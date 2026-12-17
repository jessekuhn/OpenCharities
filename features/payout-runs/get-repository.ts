import { getStore } from "@/lib/store";
import { createStoreConfirmationIndex, type ConfirmationIndex } from "./confirmations";
import { createStorePayoutRunRepository, type PayoutRunRepository } from "./repository";

/** The payout run repository the app uses (server-side only). Swap the store here, nowhere else. */
export function getPayoutRunRepository(fundraiserId: string): PayoutRunRepository {
  return createStorePayoutRunRepository(getStore(), fundraiserId);
}

/** US-13: the index that leads a recipient's link or code to their payout. */
export function getConfirmationIndex(): ConfirmationIndex {
  return createStoreConfirmationIndex(getStore());
}
