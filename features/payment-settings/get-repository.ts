import { getStore } from "@/lib/store";
import { createStorePaymentConfigRepository, type PaymentConfigRepository } from "./repository";

/** The repository the app uses (server-side only). Swap the store here, nowhere else. */
export function getPaymentConfigRepository(fundraiserId: string): PaymentConfigRepository {
  return createStorePaymentConfigRepository(getStore(), fundraiserId);
}
