import type { DocumentStore } from "@/lib/store";

/**
 * US-22 and the provider model from the team's proposal: OpenCharities integrates a provider once
 * and offers it to every organization; the organization connects the ones it wants. A provider has
 * one or more roles: a money account (donations land there, payouts leave from there), a stablecoin
 * wallet, or an off-ramp that pays out in local currency. Onboarding is simulated, and countries and
 * destinations are example data, not the providers' real terms. The list is fixed in the prototype
 * until OC admins can manage it (US-31).
 */
export type ProviderRole = "account" | "wallet" | "offramp";
/** Where an off-ramp can deliver the money. */
export type Destination = "bank" | "mobile" | "cash";

export interface PaymentProvider {
  id: string;
  name: string;
  roles: readonly ProviderRole[];
  /** Off-ramps only: countries served and ways to deliver. */
  countries?: readonly string[];
  destinations?: readonly Destination[];
}

export const ENABLED_PROVIDERS: readonly PaymentProvider[] = [
  { id: "stripe-connect", name: "Stripe Connect", roles: ["account"] },
  { id: "mollie-connect", name: "Mollie Connect", roles: ["account"] },
  { id: "adyen-platforms", name: "Adyen for Platforms", roles: ["account"] },
  { id: "bridge", name: "Bridge", roles: ["wallet"] },
  { id: "privy", name: "Privy", roles: ["wallet"] },
  { id: "yellow-card", name: "Yellow Card", roles: ["offramp"], countries: ["UG", "KE", "NG", "GH", "TZ", "RW"], destinations: ["bank", "mobile"] },
  { id: "kotani-pay", name: "Kotani Pay", roles: ["offramp"], countries: ["UG", "KE", "GH", "TZ", "ZA"], destinations: ["mobile", "cash"] },
  { id: "hercle", name: "Hercle", roles: ["wallet", "offramp"], countries: ["KE", "NG", "GH", "UA", "PH", "CO", "BR"], destinations: ["bank"] },
];

export function enabledProvider(id: string): PaymentProvider | undefined {
  return ENABLED_PROVIDERS.find((p) => p.id === id);
}

export function providersFor(role: ProviderRole): PaymentProvider[] {
  return ENABLED_PROVIDERS.filter((p) => p.roles.includes(role));
}

/** Every country at least one off-ramp serves. */
export const OFFRAMP_COUNTRIES: readonly string[] = [...new Set(providersFor("offramp").flatMap((p) => p.countries ?? []))];

export interface ProviderConnection {
  state: "connected" | "disconnected";
  providerId: string;
  /** Simulated account reference at the provider, e.g. "acct_sim_stripe_fundraiser-a". */
  accountRef: string;
  connectedAt: string;
  connectedBy: string;
  disconnectedAt?: string;
  disconnectedBy?: string;
}

/** All connections of one organization, oldest first; disconnected ones stay in the list. */
export interface Connections {
  list: ProviderConnection[];
  /** The money account where donations land; null while none is connected. */
  mainAccountId: string | null;
}

/** Demo workspaces that start with a money account (US-22 decision); B starts without to show the flow, C is not approved. */
export const CONNECTED_AT_START: readonly string[] = ["fundraiser-a", "fundraiser-d", "fundraiser-e"];
/** Of these, A and D also start with a wallet and an off-ramp, so the stablecoin routes can be tried at once. */
const STABLECOIN_AT_START: readonly string[] = ["fundraiser-a", "fundraiser-d"];

function connectionFor(providerId: string, fundraiserId: string, by: string, at: string): ProviderConnection {
  const provider = enabledProvider(providerId)!;
  const prefix = provider.roles.includes("account") ? "acct_sim" : provider.roles.includes("wallet") ? "wallet_sim" : "payout_sim";
  return { state: "connected", providerId, accountRef: `${prefix}_${providerId.split("-")[0]}_${fundraiserId}`, connectedAt: at, connectedBy: by };
}

const SEEDED_AT = "2026-11-24T09:00:00.000Z";
const stablecoinSeed = (fundraiserId: string) => (STABLECOIN_AT_START.includes(fundraiserId) ? ["bridge", "yellow-card"].map((id) => connectionFor(id, fundraiserId, "seed", SEEDED_AT)) : []);

export function startConnections(fundraiserId: string): Connections {
  if (!CONNECTED_AT_START.includes(fundraiserId)) return { list: [], mainAccountId: null };
  return { list: [connectionFor("stripe-connect", fundraiserId, "seed", SEEDED_AT), ...stablecoinSeed(fundraiserId)], mainAccountId: "stripe-connect" };
}

/** Connected providers with this role that OC still offers, in the order of OC's list. */
export function connectedProviders(connections: Connections, role: ProviderRole): PaymentProvider[] {
  const connected = new Set(connections.list.filter((c) => c.state === "connected").map((c) => c.providerId));
  return providersFor(role).filter((p) => connected.has(p.id));
}

/** The main money account, if it is connected. */
export function mainAccount(connections: Connections): PaymentProvider | null {
  return connectedProviders(connections, "account").find((p) => p.id === connections.mainAccountId) ?? null;
}

/** US-22: without a connected money account no donation arrives and nothing is paid out. */
export function isConnected(connections: Connections): boolean {
  return mainAccount(connections) !== null;
}

/** Movements stored before there were several accounts belong to the first money account ever connected. */
export function firstAccountId(connections: Connections): string | null {
  return connections.list.find((c) => enabledProvider(c.providerId)?.roles.includes("account"))?.providerId ?? null;
}

export interface ProviderConnectionRepository {
  get(): Promise<Connections>;
  /** Returns null when the provider is not on the enabled list. The first money account becomes the main one. */
  connect(providerId: string, by: string, at: Date): Promise<ProviderConnection | null>;
  /** Returns null when it is not connected. If it was the main account, another connected one takes over. */
  disconnect(providerId: string, by: string, at: Date): Promise<ProviderConnection | null>;
  /** False when the provider is not a connected money account. */
  setMain(providerId: string): Promise<boolean>;
}

/** `connection` is the format from before several providers could be connected. */
type Stored = Connections | { connection: ProviderConnection | null };

export function createStoreProviderConnectionRepository(store: DocumentStore, fundraiserId: string): ProviderConnectionRepository {
  const DOCUMENT = `provider-connection-${fundraiserId}`;
  const current = (doc: Stored | undefined): Connections => {
    if (!doc) return startConnections(fundraiserId);
    if ("list" in doc) return doc;
    const old = doc.connection;
    return { list: [...(old ? [old] : []), ...stablecoinSeed(fundraiserId)], mainAccountId: old?.state === "connected" ? old.providerId : null };
  };
  const isAccount = (id: string) => Boolean(enabledProvider(id)?.roles.includes("account"));
  return {
    async get() {
      return current(await store.get<Stored>(DOCUMENT));
    },
    async connect(providerId, by, at) {
      if (!enabledProvider(providerId)) return null;
      const connection = connectionFor(providerId, fundraiserId, by, at.toISOString());
      await store.update<Stored>(DOCUMENT, (doc) => {
        const now = current(doc);
        const known = now.list.some((c) => c.providerId === providerId);
        const next = { ...now, list: known ? now.list.map((c) => (c.providerId === providerId ? connection : c)) : [...now.list, connection] };
        return isAccount(providerId) && !isConnected(now) ? { ...next, mainAccountId: providerId } : next;
      });
      return connection;
    },
    async disconnect(providerId, by, at) {
      let out: ProviderConnection | null = null;
      await store.update<Stored>(DOCUMENT, (doc) => {
        const now = current(doc);
        const list = now.list.map((c) => {
          if (c.providerId !== providerId || c.state !== "connected") return c;
          out = { ...c, state: "disconnected", disconnectedAt: at.toISOString(), disconnectedBy: by };
          return out;
        });
        const next = { ...now, list };
        return isConnected(next) ? next : { ...next, mainAccountId: connectedProviders(next, "account")[0]?.id ?? null };
      });
      return out;
    },
    async setMain(providerId) {
      let done = false;
      await store.update<Stored>(DOCUMENT, (doc) => {
        const now = current(doc);
        done = connectedProviders(now, "account").some((p) => p.id === providerId);
        return done ? { ...now, mainAccountId: providerId } : now;
      });
      return done;
    },
  };
}
