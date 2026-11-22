import { describe, expect, it } from "vitest";
import { compareAt, costCents, readNumber, stablecoinConditions } from "./compare";
import { defaultRoutes, STANDARD_AMOUNTS_CENTS } from "./routes";

describe("route cost comparison (Objective 3)", () => {
  it("prices a route as fixed part plus share of the amount", () => {
    expect(costCents({ fixedCents: 5_00, bps: 600 }, 200_00)).toBe(17_00);
    expect(costCents({ fixedCents: 0, bps: 150 }, 33)).toBe(0);
  });

  it("reuses the closing-report fees for the stablecoin route and shares the network fee across a batch", () => {
    expect(defaultRoutes(1).stablecoin).toEqual({ fixedCents: 110, bps: 150 });
    expect(defaultRoutes(10).stablecoin).toEqual({ fixedCents: 47, bps: 150 });
  });

  it("names the cheapest route at each standard size", () => {
    const routes = defaultRoutes();
    const results = STANDARD_AMOUNTS_CENTS.map((a) => compareAt(routes, a));
    for (const r of results) expect(r.cheapest).toEqual(["stablecoin"]);
    expect(results[0]?.costs).toEqual({ bank: 26_50, remittance: 8_00, mobileMoney: 3_50, stablecoin: 1_85 });
  });

  it("finds the size where a cheaper-per-euro route overtakes, and says when it never does", () => {
    const routes = defaultRoutes();
    expect(stablecoinConditions(routes).map((c) => c.kind)).toEqual(["always_cheaper", "always_cheaper", "always_cheaper"]);

    // A route with a lower margin but a higher fixed fee: the stablecoin route wins only below the crossing.
    const lowMargin = { ...routes, bank: { fixedCents: 10_00, bps: 50 } };
    expect(stablecoinConditions(lowMargin)[0]).toEqual({ route: "bank", kind: "cheaper_below", amountCents: 89_000 });

    // A route that is cheaper both fixed and per euro: the stablecoin route never wins.
    const better = { ...routes, mobileMoney: { fixedCents: 50, bps: 100 } };
    expect(stablecoinConditions(better)[2]).toEqual({ route: "mobileMoney", kind: "never_cheaper" });

    // Cheaper per euro but dearer fixed: the stablecoin route wins above the crossing.
    const dearFixed = { ...routes, stablecoin: { fixedCents: 20_00, bps: 150 } };
    expect(stablecoinConditions(dearFixed)[1]).toEqual({ route: "remittance", kind: "cheaper_above", amountCents: 33_333 });
  });

  it("reads numbers from the form defensively", () => {
    expect(readNumber("2,5", 0, 100)).toBe(2.5);
    expect(readNumber("abc", 7, 100)).toBe(7);
    expect(readNumber("-1", 7, 100)).toBe(7);
    expect(readNumber("1000", 7, 100)).toBe(7);
    expect(readNumber(undefined, 7, 100)).toBe(7);
  });
});
