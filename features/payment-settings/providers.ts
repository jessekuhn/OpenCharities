import type { DocumentStore } from "@/lib/store";

/**
 * US-22: the payment account a fundraiser connects in its own name, from OC's
 * list of enabled providers. Onboarding is simulated; the list is fixed in the
 * prototype until OC admins can manage it (US-31).
 */
export interface PaymentProvider {
  id: string;
  name: string;
}

export const ENABLED_PROVIDERS: readonly PaymentProvider[] = [
  { id: "stripe-connect", name: "Stripe Connect (test mode)" },
  { id: "mollie-connect", name: "Mollie Connect (test mode)" },
  { id: "adyen-platforms", name: "Adyen for Platforms (test mode)" },
];

export function enabledProvider(id: string): PaymentProvider | undefined {
  return ENABLED_PROVIDERS.find((p) => p.id === id);
}

export interface ProviderConnection {
  state: "connected" | "disconnected";
  providerId: string;
  /** Simulated account reference at the provider, e.g. "acct_sim_fundraiser-a". */
  accountRef: string;
  connectedAt: string;
  connectedBy: string;
  disconnectedAt?: string;
  disconnectedBy?: string;
}

/** Demo workspaces that start connected (US-22 decision); B starts unconnected to show the flow, C is not approved. */
export const CONNECTED_AT_START: readonly string[] = ["fundraiser-a", "fundraiser-d", "fundraiser-e"];

export function startConnection(fundraiserId: string): ProviderConnection | null {
  if (!CONNECTED_AT_START.includes(fundraiserId)) return null;
  return { state: "connected", providerId: "stripe-connect", accountRef: `acct_sim_${fundraiserId}`, connectedAt: "2026-11-24T09:00:00.000Z", connectedBy: "seed" };
}

export function isConnected(connection: ProviderConnection | null): boolean {
  return connection?.state === "connected" && Boolean(enabledProvider(connection.providerId));
}

export interface ProviderConnectionRepository {
  get(): Promise<ProviderConnection | null>;
  /** Returns null when the provider is not on the enabled list. */
  connect(providerId: string, by: string, at: Date): Promise<ProviderConnection | null>;
  /** Returns null when nothing is connected. */
  disconnect(by: string, at: Date): Promise<ProviderConnection | null>;
}

type Stored = { connection: ProviderConnection | null };

export function createStoreProviderConnectionRepository(store: DocumentStore, fundraiserId: string): ProviderConnectionRepository {
  const DOCUMENT = `provider-connection-${fundraiserId}`;
  const current = (doc: Stored | undefined) => (doc ? doc.connection : startConnection(fundraiserId));
  return {
    async get() {
      return current(await store.get<Stored>(DOCUMENT));
    },
    async connect(providerId, by, at) {
      if (!enabledProvider(providerId)) return null;
      const connection: ProviderConnection = { state: "connected", providerId, accountRef: `acct_sim_${fundraiserId}`, connectedAt: at.toISOString(), connectedBy: by };
      await store.set<Stored>(DOCUMENT, { connection });
      return connection;
    },
    async disconnect(by, at) {
      let out: ProviderConnection | null = null;
      await store.update<Stored>(DOCUMENT, (doc) => {
        const now = current(doc);
        if (now?.state !== "connected") return { connection: now };
        out = { ...now, state: "disconnected", disconnectedAt: at.toISOString(), disconnectedBy: by };
        return { connection: out };
      });
      return out;
    },
  };
}
