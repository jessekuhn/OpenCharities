import { assertNotLiveKey, LiveKeyRefusedError } from "@/lib/config/stripe-guard";

export type ConfigCheck = "refused_live_mode" | "refused_live_key" | "accepted_test_key" | "unrecognised_key" | "empty";

const TEST_KEY = /^(sk|rk|pk)_test_[A-Za-z0-9]+$/;

/**
 * Decides what happens to a payment configuration someone tries to save.
 * Anything live is refused outright; this tool only ever runs in test mode.
 * Nothing is stored either way: the simulation needs no key.
 */
export function checkPaymentConfig(key: string, liveMode: boolean): ConfigCheck {
  if (liveMode) return "refused_live_mode";
  const value = key.trim();
  try {
    assertNotLiveKey(value, "payment key");
  } catch (err) {
    if (err instanceof LiveKeyRefusedError) return "refused_live_key";
    throw err;
  }
  if (!value) return "empty";
  return TEST_KEY.test(value) ? "accepted_test_key" : "unrecognised_key";
}
