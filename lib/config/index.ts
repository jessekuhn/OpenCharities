/**
 * The only place environment variables are read (lint-enforced).
 * Server-only values must never be imported from client components.
 */
import { liveKeyNames } from "./live-keys";
import { assertNoLiveKeysInEnv, assertTestKey, assertNotLiveKey } from "./stripe-guard";

export const DEFAULT_SANDBOX_API_URL = "https://sandbox-api.opencharities.com";

export type DataSource = "fixture" | "api";

export function getSandboxConfig(): { baseUrl: string; groupKey: string | undefined } {
  return {
    baseUrl: process.env.OC_SANDBOX_API_URL || DEFAULT_SANDBOX_API_URL,
    groupKey: process.env.OC_GROUP_KEY || undefined,
  };
}

export function getDataSource(): DataSource {
  return process.env.OC_DATA_SOURCE === "api" ? "api" : "fixture";
}

export function getAppUrl(): string {
  return process.env.NEXT_PUBLIC_APP_URL || "http://localhost:3001";
}

/** Folder for the local JSON document store (git-ignored). Server-side only; relative to the project root. */
export function getDataDir(): string {
  return process.env.OC_DATA_DIR || ".data";
}

/** True in a production build: session cookies are then sent over HTTPS only. */
export function isProductionBuild(): boolean {
  return process.env.NODE_ENV === "production";
}

/** Stripe secret key, guaranteed to be a test key. Throws otherwise. */
export function getStripeSecretKey(): string {
  return assertTestKey(process.env.STRIPE_SECRET_KEY, "STRIPE_SECRET_KEY");
}

export function isStripeConfigured(): boolean {
  return Boolean(process.env.STRIPE_SECRET_KEY);
}

/** Publishable key if set; refused if live. */
export function getStripePublishableKey(): string | undefined {
  const key = process.env.NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY || undefined;
  assertNotLiveKey(key, "NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY");
  return key;
}

/** Throws if any env var holds a live key. Kept from the starter; startup now uses getRefusedLiveKeyNames (US-18). */
export function assertSafeEnvironment(): void {
  assertNoLiveKeysInEnv(process.env);
}

/**
 * US-18: names of env vars holding a live key, which are therefore refused.
 * The getters above still throw for those keys, so a refused key is never used.
 */
export function getRefusedLiveKeyNames(): string[] {
  return liveKeyNames(process.env);
}

/** Which version of the app is running (set from git in next.config.ts); empty fields when unknown. */
export interface BuildInfo {
  version: string;
  story: string;
  commit: string;
  time: string;
}

export function getBuildInfo(): BuildInfo {
  return {
    version: process.env.OC_BUILD_VERSION || "dev",
    story: process.env.OC_BUILD_STORY || "",
    commit: process.env.OC_BUILD_COMMIT || "",
    time: process.env.OC_BUILD_TIME || "",
  };
}
