import { readFile } from "node:fs/promises";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { payoutDetailsKey, validateRecipient } from "@/features/recipients/recipient";
import en from "@/messages/en.json";
import { availableRoutes, chooseRoute, simulatedProviderFailure, type Payout, type PayoutRun } from "./run";
import { settle } from "./settlement";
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
    expect(payoutDetailsKey({ method: "bank", iban: IBAN_UG })).toBe(`bank:${IBAN_UG}`);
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
    for (const k of ["route_changed", "route_locked", "route_not_available"]) expect(en.Runs.notices).toHaveProperty(k);
    for (const k of ["conversion", "mobile_money", "offramp"]) expect(en.Runs.fees).toHaveProperty(k);
    for (const k of ["eur_debited", "converted_to_stablecoin", "sent_to_wallet", "sent_to_offramp", "converted_to_local"]) expect(en.TransferSteps.kinds).toHaveProperty(k);
    expect(en.Runs.failures).toHaveProperty("mobile_rejected");
  });
});
