import { readFile } from "node:fs/promises";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { payoutDetailsKey, validateRecipient } from "@/features/recipients/recipient";
import en from "@/messages/en.json";
import { OFFRAMP_COUNTRIES, startConnections, type Connections } from "@/features/payment-settings/providers";
import { checkPath, checkPlan, clickStep, completePlan, defaultPlan, missingRoutes, parsePath, pathKey, possiblePlans, providersToConnect, routeRecipient, type PathReason, type RouteRecipient, type StepId, withAccount } from "./route-plan";
import { choosePlans, retryPayout, simulatedProviderFailure, type PayoutRun } from "./run";
import { currencyFor, settle } from "./settlement";
import { COVERAGE } from "./coverage";
import { transferSteps } from "./transfer-steps";

const at = new Date("2026-12-20T09:00:00Z");
const IBAN_UG = "DE89370400440532013000"; // any valid IBAN; the country decides the route
const kampala = { method: "bank" as const, iban: IBAN_UG, country: "UG", mobileMoney: "+256772123456" };

/** A: Stripe, Bridge and Yellow Card; E: Stripe only. */
const connections = startConnections("fundraiser-a");
const onlyAccount = startConnections("fundraiser-e");

describe("US-26 route per payout", () => {
  it("keeps an optional mobile-money number; changing it counts as a change of payout details", () => {
    const ok = validateRecipient({ name: "A", country: "UG", method: "bank", iban: IBAN_UG, mobileMoney: "+256 772 123 456" });
    expect(ok.ok && ok.recipient.mobileMoney).toBe("+256772123456");
    const bad = validateRecipient({ name: "A", country: "UG", method: "bank", iban: IBAN_UG, mobileMoney: "0772" });
    expect(!bad.ok && bad.problems).toEqual(["mobile_invalid"]);
    expect(payoutDetailsKey(kampala)).not.toBe(payoutDetailsKey({ ...kampala, mobileMoney: "+256772999999" }));
    expect(payoutDetailsKey({ iban: IBAN_UG })).toBe(`bank:${IBAN_UG}`);
  });

  it("offers a route for each of the recipient's details, with the connected providers", () => {
    const paths = (r: Partial<RouteRecipient>, c = connections) => possiblePlans({ country: "UG", bank: false, wallet: false, mobile: false, ...r }, c).map(pathKey);
    expect(paths({ bank: true, mobile: true, wallet: true })).toEqual([
      "account>to:bank",
      "account>to:mobile",
      "account>wallet:bridge>to:wallet",
      "account>wallet:bridge>offramp:yellow-card>to:bank",
      "account>wallet:bridge>offramp:yellow-card>to:mobile",
    ]);
    expect(paths({ bank: true, country: "DE" })).toEqual(["account>to:bank"]); // no off-ramp inside SEPA
    expect(paths({ bank: true, mobile: true }, onlyAccount)).toEqual(["account>to:bank", "account>to:mobile"]);
    expect(paths({ bank: true }, { list: [], mainAccountId: null })).toEqual([]);
    expect(routeRecipient(kampala)).toEqual({ country: "UG", bank: true, wallet: false, mobile: true });
  });

  it("starts a payout on the recipient's default way, with the first provider that fits", () => {
    const kenya: RouteRecipient = { country: "KE", bank: false, wallet: true, mobile: false };
    expect(defaultPlan("wallet-testnet-simulated", kenya, connections)).toEqual({ route: "wallet-testnet-simulated", walletId: "bridge" });
    const bare = defaultPlan("wallet-testnet-simulated", kenya, onlyAccount);
    expect(checkPlan(bare, kenya, onlyAccount).status).toBe("incomplete"); // no wallet connected: cannot be paid yet
    expect(completePlan({ route: "stablecoin-offramp-simulated" }, { ...kenya, mobile: true }, connections)).toMatchObject({ offrampId: "yellow-card", destination: "mobile" });
  });

  it("says why a kind of route is missing and which providers would open it", () => {
    const reasons = (r: Partial<RouteRecipient>, c = connections) => Object.fromEntries(missingRoutes({ country: "UG", bank: true, wallet: false, mobile: false, ...r }, c).map((m) => [m.route, m.reason]));
    expect(reasons({ country: "MD" })["stablecoin-offramp-simulated"]).toBe("no_coverage");
    expect(reasons({ country: "AT" })["stablecoin-offramp-simulated"]).toBe("sepa_country");
    expect(reasons({})["wallet-testnet-simulated"]).toBe("no_wallet");
    expect(reasons({}, onlyAccount)["stablecoin-offramp-simulated"]).toBe("connect_provider");
    expect(providersToConnect({ country: "UA", bank: true, wallet: false, mobile: false }, connections).map((p) => p.id)).toContain("hercle");
    for (const k of ["no_iban", "no_wallet", "no_mobile", "no_bank_or_mobile", "sepa_country", "no_coverage", "connect_provider"]) expect(en.Runs.routeReasons).toHaveProperty(k);
    // Compare routes shows an off-ramp for exactly the countries a provider serves.
    expect(COVERAGE.stablecoin).toEqual(OFFRAMP_COUNTRIES);
  });

  it("checks a line of steps and names the reason when it does not work", () => {
    const all: Connections = { ...connections, list: [...connections.list, ...["kotani-pay", "hercle"].map((providerId) => ({ ...connections.list[0], providerId }))] };
    const check = (path: string, r: Partial<RouteRecipient> = {}, c = all) => {
      const out = checkPath(parsePath(path), { country: "KE", bank: true, wallet: true, mobile: true, ...r }, c);
      return out.status === "invalid" ? out.reason : out.status;
    };
    expect(check("account")).toBe("incomplete");
    expect(check("account>wallet:bridge>offramp:yellow-card")).toBe("incomplete");
    expect(check("account>wallet:hercle>offramp:hercle>to:bank")).toBe("valid"); // one provider for both steps
    expect(check("account>wallet:bridge>offramp:kotani-pay>to:cash", { bank: false, mobile: false })).toBe("valid"); // cash needs no account
    expect(checkPath(parsePath("account>wallet:bridge>offramp:yellow-card"), { country: "UA", bank: true, wallet: false, mobile: false }, all)).toEqual({ status: "invalid", reason: "provider_not_in_country", providerId: "yellow-card" });
    expect(en.RouteBuilder.reasons.provider_not_in_country.replace("{provider}", "Hercle").replace("{country}", "Kenya")).toBe("Hercle does not serve Kenya.");
    const bad: [string, PathReason, Partial<RouteRecipient>?, Connections?][] = [
      ["to:bank", "start_at_account"],
      ["account>to:bank", "no_account", {}, { list: [], mainAccountId: null }],
      ["account>wallet:privy", "not_connected"],
      ["account>offramp:yellow-card", "wallet_first"],
      ["account>to:wallet", "wallet_first"],
      ["account>to:cash", "cash_needs_offramp"],
      ["account>wallet:bridge>to:bank", "offramp_needed"],
      ["account>wallet:bridge>offramp:yellow-card>to:wallet", "offramp_pays_local"],
      ["account>wallet:bridge>offramp:yellow-card>to:cash", "provider_not_to_destination"],
      ["account>to:mobile", "mobile_not_in_country", { country: "MD" }],
      ["account>to:bank", "no_iban", { bank: false }],
      ["account>to:mobile", "no_mobile", { mobile: false }],
      ["account>wallet:bridge>to:wallet", "no_wallet", { wallet: false }],
      ["account>to:bank>wallet:bridge", "wrong_order"],
      ["account>nonsense", "wrong_order"],
    ];
    for (const [path, reason, r, c] of bad) {
      expect([path, check(path, r, c)]).toEqual([path, reason]);
      expect(en.RouteBuilder.reasons).toHaveProperty(reason);
    }
  });

  it("builds the line box by box and switches one provider without losing the rest", () => {
    const click = (path: string, step: string) => clickStep(parsePath(path), step as StepId).join(">");
    expect(click("account", "wallet:bridge")).toBe("account>wallet:bridge");
    expect(click("account>to:bank", "wallet:bridge")).toBe("account>wallet:bridge"); // goes in before the end
    expect(click("account>wallet:bridge>offramp:yellow-card>to:mobile", "offramp:kotani-pay")).toBe("account>wallet:bridge>offramp:kotani-pay>to:mobile");
    expect(click("account>wallet:bridge>offramp:yellow-card>to:mobile", "wallet:bridge")).toBe("account>wallet:bridge"); // cut there
    expect(click("account>wallet:bridge", "wallet:bridge")).toBe("account");
  });

  it("keeps the money account staff chose, next to the route", () => {
    const uganda = routeRecipient(kampala);
    const two: Connections = { ...connections, list: [...connections.list, { ...connections.list[0], providerId: "mollie-connect" }] };
    const chosen = checkPath(parsePath("account:mollie-connect>to:bank"), uganda, two);
    expect(chosen).toEqual({ status: "valid", plan: { route: "swift-simulated", accountId: "mollie-connect" } });
    // Not connected any more, or not a money account: the payout cannot be paid until another one is chosen.
    expect(checkPlan({ route: "swift-simulated", accountId: "mollie-connect" }, uganda, connections)).toEqual({ status: "invalid", reason: "not_connected", providerId: "mollie-connect" });
    expect(checkPath(parsePath("account:bridge>to:bank"), uganda, two).status).toBe("invalid");
    expect(checkPath(parsePath("account>account:mollie-connect>to:bank"), uganda, two).status).toBe("invalid");
    expect(pathKey({ route: "swift-simulated", accountId: "mollie-connect" })).toBe("account>to:bank");
    expect(withAccount(parsePath("account:mollie-connect>to:bank"), "")).toEqual(["account", "to:bank"]);
    expect(clickStep(parsePath("account>to:bank"), "account:mollie-connect")).toEqual(["account:mollie-connect", "to:bank"]);

    const run = { payouts: [{ id: "p1", state: "planned", route: "swift-simulated" }] } as PayoutRun;
    const saved = choosePlans(run, new Map([["p1", { route: "swift-simulated", accountId: "mollie-connect" }]]));
    expect(saved).toMatchObject({ changed: 1, run: { payouts: [{ accountId: "mollie-connect" }] } });
    expect(choosePlans(saved.run, new Map([["p1", { route: "swift-simulated" }]])).run.payouts[0]).not.toHaveProperty("accountId"); // back to automatic
    // A retry on another route still leaves the chosen account.
    const failed = { ...saved.run, payouts: [{ ...saved.run.payouts[0], state: "failed" as const }] };
    expect(retryPayout(failed, "p1", { route: "mobile-money-simulated" }, { id: "s", name: "S" }, at)).toMatchObject({ ok: true, payout: { route: "mobile-money-simulated", accountId: "mollie-connect" } });
  });

  it("pays mobile money in SEPA countries in euros, not dollars", () => {
    expect(currencyFor("mobile-money-simulated", "AT")).toBe("EUR");
    expect(settle("mobile-money-simulated", 50_000, "AT", at)).toMatchObject({ currency: "EUR", rate: 10_000, landedMinor: 49_000 });
  });

  it("saves several routes at once and keeps the ones that cannot be used", () => {
    const run = { payouts: [{ id: "p1", state: "planned", route: "swift-simulated" }, { id: "p2", state: "planned", route: "swift-simulated" }, { id: "p3", state: "paid_out", route: "swift-simulated" }] } as PayoutRun;
    const offramp = { route: "stablecoin-offramp-simulated", walletId: "bridge", offrampId: "yellow-card", destination: "mobile" } as const;
    const out = choosePlans(run, new Map([["p1", offramp], ["p2", null], ["p3", offramp], ["nope", offramp]]));
    expect([out.changed, out.refused]).toEqual([1, 3]);
    expect(out.run.payouts[0]).toEqual({ id: "p1", state: "planned", ...offramp });
    expect(out.run.payouts.slice(1).map((p) => p.route)).toEqual(["swift-simulated", "swift-simulated"]);
    // Back to a direct route: the providers go with the old route.
    expect(choosePlans(out.run, new Map([["p1", { route: "mobile-money-simulated" }]])).run.payouts[0]).toEqual({ id: "p1", state: "planned", route: "mobile-money-simulated" });
    expect(choosePlans(run, new Map([["p1", { route: "swift-simulated" }]]))).toMatchObject({ changed: 0, refused: 0 }); // unchanged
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
    // On the off-ramp route the chosen destination decides.
    expect(simulatedProviderFailure(r, "stablecoin-offramp-simulated", "mobile")).toBe("mobile_rejected");
    expect(simulatedProviderFailure(r, "stablecoin-offramp-simulated", "bank")).toBeNull();
    expect(simulatedProviderFailure(r, "stablecoin-offramp-simulated", "cash")).toBeNull();
  });

  it("guards the route change and has every message", async () => {
    const action = await readFile(path.join(__dirname, "route-actions.ts"), "utf8");
    expect(action).toMatch(/requireStaff\(locale, `\/runs\/\$\{runId\}`, "plan"\)/);
    expect(action).toMatch(/requireStaff\(locale, `\/runs\/\$\{runId\}\/routes`, "plan"\)/);
    expect(action).toMatch(/checkPath\(account === undefined \? chosen : withAccount\(chosen, account\), details, connections\)/); // every choice is checked again on the server
    expect(await readFile(path.join(__dirname, "actions.ts"), "utf8")).toMatch(/c\.status !== "valid"\)\) return back\("route_not_ready"\)/);
    for (const k of ["route_changed", "routes_unchanged", "routes_some_refused", "route_not_available"]) expect(en.Runs.notices).toHaveProperty(k);
    for (const k of ["conversion", "mobile_money", "offramp"]) expect(en.Runs.fees).toHaveProperty(k);
    for (const k of ["eur_debited", "converted_to_stablecoin", "sent_to_wallet", "sent_to_offramp", "converted_to_local"]) expect(en.TransferSteps.kinds).toHaveProperty(k);
    expect(en.Runs.failures).toHaveProperty("mobile_rejected");
  });
});
