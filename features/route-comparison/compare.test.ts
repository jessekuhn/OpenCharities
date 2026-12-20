import { describe, expect, it } from "vitest";
import { settle } from "@/features/payout-runs/settlement";
import en from "@/messages/en.json";
import { compareRoutes, COMPARED_ROUTES, CORRIDORS, TARIFF_SHEET_DATE } from "./compare";

const at = new Date("2026-12-20T09:00:00Z");
const byRoute = (country: string, cents: number) => Object.fromEntries(compareRoutes(country, cents, at).map((r) => [r.route, r]));

describe("US-12 route comparison", () => {
  it("shows on-ramp, network fee, off-ramp, FX spread and total for EUR → UGX at €500, cheapest first", () => {
    const rows = compareRoutes("UG", 50_000, at);
    const sums = rows.map((r) => (r.data ? [r.route, r.onRamp.cents, r.networkFee.cents, r.offRamp.cents, r.fxSpread.cents, r.totalCents] : [r.route]));
    expect(sums).toEqual([
      ["mobile_money", 0, 1_000, 0, 0, 1_000], // 2%, conversion included
      ["bank", 0, 450, 0, 750, 1_200], // €4.50 + 1.5% FX
      ["stablecoin", 250, 500, 500, 0, 1_250], // 0.5% + 1% + 1%
      ["mto", 0, 399, 0, 1_250, 1_649], // €3.99 + 2.5% FX
    ]);
    expect(rows[0]).toMatchObject({ route: "mobile_money", cheapest: true });
    expect(rows.filter((r) => r.data && r.cheapest)).toHaveLength(1);
  });

  it("uses the same terms as the payout quotes, so the comparison and the quote agree", () => {
    const r = byRoute("UG", 500_000);
    for (const [route, app] of [["bank", "swift-simulated"], ["mobile_money", "mobile-money-simulated"], ["stablecoin", "stablecoin-offramp-simulated"]] as const) {
      const s = settle(app, 500_000, "UG", at);
      const row = r[route];
      expect(row.data && [row.totalCents, row.landedMinor, row.currency]).toEqual([s.feeCents, s.landedMinor, s.currency]);
    }
    expect(r.mto).toMatchObject({ data: true, payable: false });
  });

  it("gives every figure its source and date", () => {
    const row = byRoute("KE", 5_000).bank;
    if (!row.data) throw new Error("bank has data everywhere");
    expect([row.onRamp, row.networkFee, row.offRamp].map((f) => [f.source, f.asOf])).toEqual(Array(3).fill(["tariff_sheet", TARIFF_SHEET_DATE]));
    expect([row.fxSpread.source, row.fxSpread.asOf]).toEqual(["rate_sheet", "2026-12-20"]);
  });

  it("marks routes without verified data for the corridor as 'no data', and lists them last", () => {
    const rows = compareRoutes("MD", 50_000, at); // Moldova: bank only
    expect(rows.map((r) => [r.route, r.data])).toEqual([["bank", true], ["mto", false], ["mobile_money", false], ["stablecoin", false]]);
    expect(CORRIDORS).not.toContain("DE");
    expect(compareRoutes("DE", 50_000, at).every((r) => !r.data)).toBe(true);
  });

  it("never charges more than the amount, even for €1", () => {
    for (const r of compareRoutes("UG", 100, at)) if (r.data) expect(r.totalCents).toBeLessThanOrEqual(100);
  });

  it("has every label", () => {
    for (const k of COMPARED_ROUTES) expect(en.Compare.routes).toHaveProperty(k);
    expect(Object.keys(en.Compare.speeds)).toEqual(["days_2_5", "same_day", "minutes", "within_hour"]);
    expect(en.Compare.noData).toMatch(/^No data/);
  });
});
