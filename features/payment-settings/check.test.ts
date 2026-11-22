import { describe, expect, it } from "vitest";
import { checkPaymentConfig } from "./check";

describe("checkPaymentConfig (T2-M1)", () => {
  it("refuses live keys and the live toggle", () => {
    expect(checkPaymentConfig("sk_live_invented123", false)).toBe("refused_live_key");
    expect(checkPaymentConfig("  rk_live_abc ", false)).toBe("refused_live_key");
    expect(checkPaymentConfig("pk_live_abc", false)).toBe("refused_live_key");
    expect(checkPaymentConfig("", true)).toBe("refused_live_mode");
    expect(checkPaymentConfig("sk_test_abc", true)).toBe("refused_live_mode");
  });

  it("accepts test keys and names anything else", () => {
    expect(checkPaymentConfig("sk_test_abc123", false)).toBe("accepted_test_key");
    expect(checkPaymentConfig("hello", false)).toBe("unrecognised_key");
    expect(checkPaymentConfig("   ", false)).toBe("empty");
  });
});
