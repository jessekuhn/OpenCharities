import type { DocumentStore } from "@/lib/store";
import type { AcceptedPaymentConfig } from "./check";

/** The payment configuration as it is stored: always test mode, never a full key. */
export interface StoredPaymentConfig extends AcceptedPaymentConfig {
  savedAt: string;
}

/** Storage seam for the payment configuration. Features and screens only see this interface. */
export interface PaymentConfigRepository {
  /** The saved configuration, or null if none was saved (the app then runs on the simulated rail without a key). */
  get(): Promise<StoredPaymentConfig | null>;
  save(config: AcceptedPaymentConfig, savedAt: Date): Promise<StoredPaymentConfig>;
}

/**
 * One configuration per fundraiser (US-01): the document key carries the fundraiser,
 * so staff of fundraiser A never read or overwrite fundraiser B's settings.
 */
export function createStorePaymentConfigRepository(store: DocumentStore, fundraiserId: string): PaymentConfigRepository {
  const DOCUMENT = `payment-config-${fundraiserId}`;
  return {
    async get() {
      return (await store.get<StoredPaymentConfig>(DOCUMENT)) ?? null;
    },
    async save(config, savedAt) {
      // Re-assert the fence at the storage boundary: nothing but test mode is ever written.
      if (config.mode !== "test") throw new Error("Only a test-mode payment configuration can be stored.");
      const stored: StoredPaymentConfig = { ...config, savedAt: savedAt.toISOString() };
      await store.set(DOCUMENT, stored);
      return stored;
    },
  };
}
