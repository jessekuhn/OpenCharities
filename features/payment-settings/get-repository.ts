import { getStore } from "@/lib/store";
import { createStoreProviderConnectionRepository, isConnected, type ProviderConnectionRepository } from "./providers";
import { createStorePaymentConfigRepository, type PaymentConfigRepository } from "./repository";

/** The repository the app uses (server-side only). Swap the store here, nowhere else. */
export function getPaymentConfigRepository(fundraiserId: string): PaymentConfigRepository {
  return createStorePaymentConfigRepository(getStore(), fundraiserId);
}

/** US-22: the fundraiser's connected payment account. */
export function getProviderConnectionRepository(fundraiserId: string): ProviderConnectionRepository {
  return createStoreProviderConnectionRepository(getStore(), fundraiserId);
}

/** US-22: runs and pay-outs need a connected payment account. */
export async function isProviderConnected(fundraiserId: string): Promise<boolean> {
  return isConnected(await getProviderConnectionRepository(fundraiserId).get());
}
