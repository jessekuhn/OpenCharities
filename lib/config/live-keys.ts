import { assertNotLiveKey, LiveKeyRefusedError } from "./stripe-guard";

/**
 * US-18: names every variable in `env` that holds a live Stripe key.
 * Uses the starter's own guard, so "live" means exactly what it means there.
 * Returns the variable names only, never the values.
 */
export function liveKeyNames(env: Record<string, string | undefined>): string[] {
  const names: string[] = [];
  for (const [name, value] of Object.entries(env)) {
    try {
      assertNotLiveKey(value, name);
    } catch (err) {
      if (!(err instanceof LiveKeyRefusedError)) throw err;
      names.push(name);
    }
  }
  return names.sort();
}
