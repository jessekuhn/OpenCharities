import { describe, expect, it } from "vitest";
import { getStripePublishableKey, getStripeSecretKey } from "./index";
import { liveKeyNames } from "./live-keys";

describe("US-18 live keys in the environment", () => {
  it("names every variable that holds a live key, and nothing else", () => {
    expect(
      liveKeyNames({
        STRIPE_SECRET_KEY: "sk_live_invented123",
        NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY: "pk_live_invented456",
        OTHER: "sk_test_fine",
        EMPTY: undefined,
      }),
    ).toEqual(["NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY", "STRIPE_SECRET_KEY"]);
  });

  it("finds nothing in a test-mode environment", () => {
    expect(liveKeyNames({ STRIPE_SECRET_KEY: "sk_test_abc", PATH: "/usr/bin" })).toEqual([]);
  });

  it("never hands a refused live key to the code that would use it", () => {
    const saved = { ...process.env };
    try {
      process.env.STRIPE_SECRET_KEY = "sk_live_invented123";
      process.env.NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY = "pk_live_invented456";
      expect(() => getStripeSecretKey()).toThrow(/LIVE Stripe key/);
      expect(() => getStripePublishableKey()).toThrow(/LIVE Stripe key/);
    } finally {
      process.env = saved;
    }
  });
});
