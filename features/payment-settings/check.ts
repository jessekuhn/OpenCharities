/**
 * US-18: decides whether a payment configuration may be saved.
 *
 * The module is test mode only. A live key, the live mode or a live network is
 * refused outright, whatever else the configuration says. The function is pure,
 * so the rule is the same on the server, in tests and in any later port.
 */

export const PAYMENT_MODES = ["test", "live"] as const;
export type PaymentMode = (typeof PAYMENT_MODES)[number];

/** Payout networks the settings screen offers. Mainnets are listed so they can be refused visibly. */
export const PAYOUT_NETWORKS = ["simulated", "ethereum-sepolia", "base-sepolia", "ethereum-mainnet", "base-mainnet"] as const;
export type PayoutNetwork = (typeof PAYOUT_NETWORKS)[number];

const LIVE_NETWORKS: ReadonlySet<PayoutNetwork> = new Set(["ethereum-mainnet", "base-mainnet"]);

/** Live Stripe keys of any kind (secret, restricted, publishable), anywhere in the value, any case. */
const LIVE_KEY = /(sk|rk|pk)_live_/i;
/** The two kinds of Stripe test key that may act on the server side. */
const TEST_SECRET_KEY = /^(sk|rk)_test_[A-Za-z0-9]+$/;

export type Refusal = "live_key" | "live_mode" | "live_network" | "not_a_test_key" | "unknown_network" | "unknown_mode";

export interface PaymentConfigInput {
  /** Stripe secret or restricted key as typed; may be empty (simulated funding needs none). */
  key: string;
  mode: string;
  network: string;
}

/** What is kept after a configuration is accepted. The key itself is never kept. */
export interface AcceptedPaymentConfig {
  mode: "test";
  network: PayoutNetwork;
  /** For example "sk_test_…a1b2", or null when no key was given. */
  keyHint: string | null;
}

export type PaymentConfigCheck = { ok: true; config: AcceptedPaymentConfig } | { ok: false; refusals: Refusal[] };

export function isLiveKey(value: string): boolean {
  return LIVE_KEY.test(value);
}

export function isLiveNetwork(network: PayoutNetwork): boolean {
  return LIVE_NETWORKS.has(network);
}

/** Shows only the key's kind and its last four characters. */
export function maskKey(key: string): string {
  const prefix = /^[a-z]{2}_(test|live)_/i.exec(key)?.[0] ?? "";
  return `${prefix}…${key.slice(-4)}`;
}

function isNetwork(value: string): value is PayoutNetwork {
  return (PAYOUT_NETWORKS as readonly string[]).includes(value);
}

export function checkPaymentConfig(input: PaymentConfigInput): PaymentConfigCheck {
  const key = input.key.trim();
  const refusals: Refusal[] = [];

  // Live first: a live setting is always named as live, never as a mere typo.
  if (input.mode === "live") refusals.push("live_mode");
  else if (input.mode !== "test") refusals.push("unknown_mode");

  if (key && isLiveKey(key)) refusals.push("live_key");
  else if (key && !TEST_SECRET_KEY.test(key)) refusals.push("not_a_test_key");

  if (!isNetwork(input.network)) refusals.push("unknown_network");
  else if (isLiveNetwork(input.network)) refusals.push("live_network");

  if (refusals.length > 0 || !isNetwork(input.network)) return { ok: false, refusals };
  return { ok: true, config: { mode: "test", network: input.network, keyHint: key ? maskKey(key) : null } };
}

/** True when at least one refusal is about going live (as opposed to a typing mistake). */
export function refusesLive(refusals: readonly Refusal[]): boolean {
  return refusals.some((r) => r === "live_key" || r === "live_mode" || r === "live_network");
}
