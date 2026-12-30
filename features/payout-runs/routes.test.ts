import { readFile } from "node:fs/promises";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { payoutDetailsKey, validateRecipient } from "@/features/recipients/recipient";
import en from "@/messages/en.json";
import { availableRoutes, chooseRoute, chooseRoutes, routeOptions, simulatedProviderFailure, type Payout, type PayoutRun } from "./run";
import { currencyFor, settle } from "./settlement";
import { COVERAGE } from "./coverage";
import { transferSteps } from "./transfer-steps";

const at = new Date("2026-12-20T09:00:00Z");
const IBAN_UG = "DE89370400440532013000"; // any valid IBAN; the country decides the route
const kampala = { method: "bank" as const, iban: IBAN_UG, country: "UG", mobileMoney: "+256772123456" };

describe("US-26 route per payout", () => {
  it("keeps an optional mobile-money number; changing it counts as a change of payout details", () => {
    const ok = validateRecipient({ name: "A", country: "UG", method: "bank", iban: IBAN_UG, mobileMoney: "+256 772 123 456" });
    expect(ok.ok && ok.recipient.mobileMoney).toBe("+256772123456");
    const bad = validateRecipient({ name: "A", country: "UG", method: "bank", iban: IBAN_UG, mobileMoney: "0772" });
    expect(!bad.ok && bad.problems).toEqual(["mobile_invalid"]);
    expect(payoutDetailsKey(kampala)).not.toBe(payoutDetailsKey({ ...kampala, mobileMoney: "+256772999999" }));
    expect(payoutDetailsKey({ iban: IBAN_UG })).toBe(`bank:${IBAN_UG}`);
  });

  it("offers the routes the recipient's details allow; the off-ramp only outside SEPA", () => {
    expect(availableRoutes(kampala)).toEqual(["swift-simulated", "mobile-money-simulated", "stablecoin-offramp-simulated"]);
    expect(availableRoutes({ method: "bank", iban: IBAN_UG, country: "DE" })).toEqual(["sepa-simulated"]);
    expect(availableRoutes({ method: "wallet", walletAddress: "0xabc", country: "KE", mobileMoney: "+254700000001" })).toEqual([
      "wallet-testnet-simulated",
      "mobile-money-simulated",
      "stablecoin-offramp-simulated",
    ]);
  });

  it("lets one recipient have an IBAN, a wallet and a mobile number, and offers a route for each", () => {
    const all = { ...kampala, walletAddress: "0x52908400098527886E0F7030069857D2E4169EE7" };
    expect(availableRoutes(all)).toEqual(["swift-simulated", "wallet-testnet-simulated", "mobile-money-simulated", "stablecoin-offramp-simulated"]);
    expect(availableRoutes({ ...all, method: "wallet" })[0]).toBe("wallet-testnet-simulated"); // the default comes first
    expect(availableRoutes({ method: "mobile", country: "KE", mobileMoney: "+254700000001" })).toEqual(["mobile-money-simulated", "stablecoin-offramp-simulated"]);
  });

  it("uses the comparison's country list and says why a route is not possible", () => {
    const reason = (r: Parameters<typeof routeOptions>[0], route: string) => routeOptions(r).find((o) => o.route === route)?.reason;
    expect(reason({ method: "bank", iban: IBAN_UG, country: "MD" }, "stablecoin-offramp-simulated")).toBe("no_coverage");
    expect(reason({ method: "bank", iban: IBAN_UG, country: "AT" }, "stablecoin-offramp-simulated")).toBe("sepa_country");
    expect(reason({ method: "wallet", walletAddress: "0x1", country: "UG" }, "stablecoin-offramp-simulated")).toBe("no_bank_or_mobile");
    expect(reason(kampala, "wallet-testnet-simulated")).toBe("no_wallet");
    for (const country of COVERAGE.stablecoin) expect(reason({ ...kampala, country }, "stablecoin-offramp-simulated")).toBeNull();
    for (const k of ["no_iban", "no_wallet", "no_mobile", "no_bank_or_mobile", "sepa_country", "no_coverage"]) expect(en.Runs.routeReasons).toHaveProperty(k);
  });

  it("pays mobile money in SEPA countries in euros, not dollars", () => {
    expect(currencyFor("mobile-money-simulated", "AT")).toBe("EUR");
    expect(settle("mobile-money-simulated", 50_000, "AT", at)).toMatchObject({ currency: "EUR", rate: 10_000, landedMinor: 49_000 });
  });

  it("saves several routes at once and keeps the ones that cannot be used", () => {
    const run = { payouts: [{ id: "p1", recipientId: "r1", state: "planned", route: "swift-simulated" }, { id: "p2", recipientId: "r1", state: "planned", route: "swift-simulated" }, { id: "p3", recipientId: "r1", state: "paid_out", route: "swift-simulated" }] } as PayoutRun;
    const out = chooseRoutes(run, new Map([["p1", "mobile-money-simulated"], ["p2", "wallet-testnet-simulated"], ["p3", "mobile-money-simulated"]]), () => availableRoutes(kampala));
    expect([out.changed, out.refused]).toEqual([1, 2]);
    expect(out.run.payouts.map((p) => p.route)).toEqual(["mobile-money-simulated", "swift-simulated", "swift-simulated"]);
    expect(chooseRoutes(run, new Map([["p1", "swift-simulated"]]), () => [])).toMatchObject({ changed: 0, refused: 0 }); // unchanged
  });

  it("changes the route of planned payouts only, and only to an allowed route", () => {
    const payout = { id: "p1", state: "planned", route: "swift-simulated" } as Payout;
    const run = { payouts: [payout] } as PayoutRun;
    const allowed = availableRoutes(kampala);
    const out = chooseRoute(run, "p1", "stablecoin-offramp-simulated", allowed);
    expect(out.ok && out.run.payouts[0].route).toBe("stablecoin-offramp-simulated");
    expect(chooseRoute(run, "p1", "wallet-testnet-simulated", allowed)).toEqual({ ok: false, reason: "route_not_available" });
    expect(chooseRoute({ payouts: [{ ...payout, state: "paid_out" }] } as PayoutRun, "p1", "mobile-money-simulated", allowed)).toEqual({ ok: false, reason: "not_planned" });
    expect(chooseRoute(run, "nope", "mobile-money-simulated", allowed)).toEqual({ ok: false, reason: "not_found" });
  });

  it("prices mobile money and the off-ramp in local currency, converting only at pay-out", () => {
    // €500 mobile money: 2% = €10; 490 × 4,050 = 1,984,500 UGX
    expect(settle("mobile-money-simulated", 50_000, "UG", at)).toMatchObject({ feeCents: 1_000, currency: "UGX", landedMinor: 1_984_500 });
    // €500 off-ramp: 0.5% 250 + 1% 500 + 1% 500 = €12.50; 487.50 × 4,050 = 1,974,375 UGX
    const s = settle("stablecoin-offramp-simulated", 50_000, "UG", at);
    expect(s.fees.map((f) => [f.kind, f.cents])).toEqual([["conversion", 250], ["network", 500], ["offramp", 500]]);
    expect(s).toMatchObject({ feeCents: 1_250, currency: "UGX", landedMinor: 1_974_375, rateDate: "2026-12-20" });
  });

  it("lists every stablecoin step with its own reference and status, all simulated", () => {
    const p = { id: "p1", reference: "PO-0009", route: "stablecoin-offramp-simulated" as const };
    const steps = transferSteps(p, settle(p.route, 50_000, "UG", at))!;
    expect(steps.map((s) => [s.kind, s.reference, s.status, s.simulated, s.currency, s.amountMinor])).toEqual([
      ["eur_debited", "PO-0009-S1", "completed", true, "EUR", 50_000],
      ["converted_to_stablecoin", "PO-0009-S2", "completed", true, "USDC", 53_979], // 497.50 × 1.085
      ["sent_to_offramp", "PO-0009-S3", "completed", true, "USDC", 53_436], // 492.50 × 1.085
      ["converted_to_local", "PO-0009-S4", "completed", true, "UGX", 1_974_375],
    ]);
    expect(steps[2].txId).toMatch(/^0x[0-9a-f]{64}$/);
    const wallet = transferSteps({ ...p, route: "wallet-testnet-simulated" }, settle("wallet-testnet-simulated", 50_000, "UG", at))!;
    expect(wallet.map((s) => s.kind)).toEqual(["eur_debited", "converted_to_stablecoin", "sent_to_wallet"]);
    expect(wallet[2].amountMinor).toBe(settle("wallet-testnet-simulated", 50_000, "UG", at).landedMinor);
    expect(transferSteps({ ...p, route: "swift-simulated" }, settle("swift-simulated", 50_000, "UG", at))).toBeNull();
  });

  it("lets the simulated mobile operator reject test numbers ending in 0000", () => {
    const r = { ...kampala, mobileMoney: "+256770000000" };
    expect(simulatedProviderFailure(r, "mobile-money-simulated")).toBe("mobile_rejected");
    expect(simulatedProviderFailure(r, "swift-simulated")).toBeNull();
  });

  it("guards the route change and has every message", async () => {
    const action = await readFile(path.join(__dirname, "route-actions.ts"), "utf8");
    expect(action).toMatch(/requireStaff\(locale, `\/runs\/\$\{runId\}`, "plan"\)/);
    expect(action).toMatch(/availableRoutes\(recipient\)/);
    for (const k of ["route_changed", "routes_unchanged", "routes_some_refused", "route_not_available"]) expect(en.Runs.notices).toHaveProperty(k);
    for (const k of ["conversion", "mobile_money", "offramp"]) expect(en.Runs.fees).toHaveProperty(k);
    for (const k of ["eur_debited", "converted_to_stablecoin", "sent_to_wallet", "sent_to_offramp", "converted_to_local"]) expect(en.TransferSteps.kinds).toHaveProperty(k);
    expect(en.Runs.failures).toHaveProperty("mobile_rejected");
  });
});
