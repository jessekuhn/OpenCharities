import { getRefusedLiveKeyNames } from "@/lib/config";

/**
 * Runs once when the server boots.
 *
 * US-18 (changed from the starter): a live Stripe key anywhere in the env is
 * refused, but the server no longer exits. It keeps running in test mode, every
 * screen shows the refusal (features/test-mode), and the config getters still
 * throw for the refused key, so it can never be used. The starter's hard stop
 * gave a browser only a connection error, not the on-screen message US-18 asks for.
 */
export function register(): void {
  const refused = getRefusedLiveKeyNames();
  if (refused.length > 0) {
    console.error(
      `[test mode] Refused live payment key(s) in ${refused.join(", ")}. ` +
        "They are never used; the app stays in test mode. Remove them from .env.local.",
    );
  }
}
