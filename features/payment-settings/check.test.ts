import { describe, expect, it } from "vitest";
import { checkPaymentConfig, maskKey, refusesLive } from "./check";

const base = { key: "", mode: "test", network: "simulated" };

describe("US-18 payment configuration check", () => {
  it.each(["sk_live_51Hinvented", "rk_live_abc", "pk_live_abc", "SK_LIVE_abc", "  sk_live_abc  ", "sk_live_"])(
    "refuses the live key %j",
    (key) => {
      const result = checkPaymentConfig({ ...base, key });
      expect(result).toEqual({ ok: false, refusals: ["live_key"] });
    },
  );

  it("refuses the live mode even with a test key", () => {
    expect(checkPaymentConfig({ ...base, key: "sk_test_abc", mode: "live" })).toEqual({ ok: false, refusals: ["live_mode"] });
  });

  it.each(["ethereum-mainnet", "base-mainnet"])("refuses the live network %s", (network) => {
    expect(checkPaymentConfig({ ...base, network })).toEqual({ ok: false, refusals: ["live_network"] });
  });

  it("names every live setting at once", () => {
    const result = checkPaymentConfig({ key: "sk_live_x", mode: "live", network: "base-mainnet" });
    expect(result).toEqual({ ok: false, refusals: ["live_mode", "live_key", "live_network"] });
    expect(refusesLive(result.ok ? [] : result.refusals)).toBe(true);
  });

  it("rejects keys that are not Stripe test secret keys, without calling them live", () => {
    for (const key of ["hello", "pk_test_abc", "whsec_abc", "sk_test_"]) {
      const result = checkPaymentConfig({ ...base, key });
      expect(result).toEqual({ ok: false, refusals: ["not_a_test_key"] });
      expect(refusesLive(result.ok ? [] : result.refusals)).toBe(false);
    }
  });

  it("rejects values the form never offers", () => {
    expect(checkPaymentConfig({ ...base, mode: "sandbox" })).toEqual({ ok: false, refusals: ["unknown_mode"] });
    expect(checkPaymentConfig({ ...base, network: "polygon" })).toEqual({ ok: false, refusals: ["unknown_network"] });
  });

  it("accepts a test key on a testnet and keeps only a masked hint", () => {
    expect(checkPaymentConfig({ key: " sk_test_51Abc123xyz9 ", mode: "test", network: "ethereum-sepolia" })).toEqual({
      ok: true,
      config: { mode: "test", network: "ethereum-sepolia", keyHint: "sk_test_…xyz9" },
    });
  });

  it("accepts the course's restricted test keys and an empty key (simulated funding)", () => {
    expect(checkPaymentConfig({ ...base, key: "rk_test_abc1234" }).ok).toBe(true);
    expect(checkPaymentConfig(base)).toEqual({ ok: true, config: { mode: "test", network: "simulated", keyHint: null } });
  });

  it("masks keys down to their kind and last four characters", () => {
    expect(maskKey("sk_test_51Abc123xyz9")).toBe("sk_test_…xyz9");
    expect(maskKey("rk_test_abcd")).toBe("rk_test_…abcd");
  });
});
