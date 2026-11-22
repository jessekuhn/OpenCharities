import { describe, expect, it } from "vitest";
import { buildClosingReport } from "./fees";

describe("closing report (T2-S1b)", () => {
  it("names every fee for BAT-0016 and sums exactly", () => {
    const r = buildClosingReport({ id: "BAT-0016", ngoId: "NGO-007", groups: [{ channel: "bank_transfer", payouts: 5, cents: 218_21 }] });
    expect(r.leftCents).toBe(218_21);
    expect(r.lines.map((l) => [l.kind, l.amountCents])).toEqual([
      ["conversion", 109],
      ["network", 70],
      ["offRamp", 200],
      ["fxSpread", 218],
    ]);
    expect(r.feesCents).toBe(597);
    expect(r.landedCents).toBe(212_24);
    expect(r.leftCents - r.lines.reduce((s, l) => s + l.amountCents, 0)).toBe(r.landedCents);
  });

  it("adds a network and an off-ramp line per channel in a run", () => {
    const r = buildClosingReport({
      id: "RUN-1",
      ngoId: "NGO-001",
      groups: [
        { channel: "cash_pickup", payouts: 1, cents: 50_00 },
        { channel: "voucher", payouts: 2, cents: 100_00 },
      ],
    });
    expect(r.lines.filter((l) => l.kind === "network")).toHaveLength(2);
    expect(r.lines.filter((l) => l.kind === "offRamp").map((l) => l.amountCents)).toEqual([60, 30]);
    expect(r.leftCents - r.feesCents).toBe(r.landedCents);
  });
});
