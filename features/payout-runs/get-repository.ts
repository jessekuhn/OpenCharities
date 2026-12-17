import { getStore } from "@/lib/store";
import { createStorePayoutRunRepository, type PayoutRunRepository } from "./repository";

/** The payout run repository the app uses (server-side only). Swap the store here, nowhere else. */
export function getPayoutRunRepository(fundraiserId: string): PayoutRunRepository {
  return createStorePayoutRunRepository(getStore(), fundraiserId);
}
