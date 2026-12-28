import { describe, expect, it } from "vitest";
import en from "@/messages/en.json";
import { payOutRun, reservedCents, retryPayout, runStatus, runTotalCents, simulatedProviderOutcome, stuckDays, type Payout, type PayoutRun } from "./run";

const at = new Date("2026-12-20T10:00:00Z");
const by = { id: "staff-a", name: "Alex (staff, A)" };
const payout = (over: Partial<Payout>): Payout => ({ id: "p1", reference: "PO-0007", recipientId: "r1", recipientName: "Amina", amountCents: 10_000, route: "swift-simulated", country: "UG", state: "planned", ...over });
const run = (...payouts: Payout[]): PayoutRun => ({ id: "run1", reference: "RUN-0003", amountEachCents: 10_000, createdAt: at.toISOString(), createdBy: "staff-a", payouts });
const secret = new Map([["p1", { token: "t", code: "123456" }]]);

describe("one run status for the list and the run page", () => {
  const states = (...s: Payout["state"][]) => runStatus(run(...s.map((state, i) => payout({ id: `p${i}`, state }))));
  it("counts only sent payouts as confirmable", () => {
    expect(states("confirmed", "paid_out", "failed", "stuck", "blocked")).toEqual({ kind: "sent", confirmed: 1, count: 2 });
    expect(states("paid_out", "planned")).toEqual({ kind: "planned" });
  });
  it("names the state when nothing was sent", () => {
    expect([states("failed", "blocked"), states("stuck"), states("blocked")]).toEqual([
      { kind: "none_sent", state: "failed" },
      { kind: "none_sent", state: "stuck" },
      { kind: "none_sent", state: "blocked" },
    ]);
  });
});

describe("US-09 failed or stuck payouts: retry or switch route", () => {
  it("the simulated provider fails details ending 0000 and holds those ending 9999", () => {
    expect(simulatedProviderOutcome({ method: "bank", iban: "UG00TEST0000", walletAddress: undefined }, "swift-simulated")).toBe("account_closed");
    expect(simulatedProviderOutcome({ method: "bank", iban: "UG00TEST9999", walletAddress: undefined }, "swift-simulated")).toBe("stuck");
    // The check follows the route: the same recipient's mobile number decides on mobile money.
    expect(simulatedProviderOutcome({ method: "bank", iban: "UG00TEST9999", walletAddress: undefined, mobileMoney: "+256700111222" }, "mobile-money-simulated")).toBeNull();
  });

  it("a stuck payout gets no link, keeps its money reserved in the pot, and shows the days waited", () => {
    const { run: after, stuck, paid } = payOutRun(run(payout({})), secret, at, new Map(), new Map([["p1", "stuck"]]));
    expect([stuck.length, paid.length]).toEqual([1, 0]);
    expect(after.payouts[0]).toMatchObject({ state: "stuck", stuckAt: at.toISOString() });
    expect(after.payouts[0].confirmToken).toBeUndefined();
    expect([reservedCents([after]), runTotalCents(after)]).toEqual([10_000, 10_000]);
    expect(stuckDays(after.payouts[0], new Date("2026-12-23T11:00:00Z"))).toBe(3);
    expect(stuckDays(after.payouts[0], at, 14)).toBe(14);
  });

  it("retry puts a failed payout back to planned on the same route, same id and reference, and keeps the attempt", () => {
    const failed = payout({ state: "failed", failure: { code: "account_closed", at: "2026-12-19T09:00:00.000Z" } });
    const r = retryPayout(run(failed), "p1", "swift-simulated", ["swift-simulated", "mobile-money-simulated"], by, at);
    if (!r.ok) throw new Error(r.reason);
    expect(r.payout).toMatchObject({ id: "p1", reference: "PO-0007", state: "planned", route: "swift-simulated" });
    expect(r.payout.failure).toBeUndefined();
    expect(r.payout.attempts).toEqual([{ route: "swift-simulated", outcome: "failed", code: "account_closed", at: "2026-12-19T09:00:00.000Z", retriedAt: at.toISOString(), retriedBy: "staff-a", retriedByName: by.name, newRoute: "swift-simulated" }]);
  });

  it("switching route moves a stuck payout to another allowed route, still with the same reference", () => {
    const stuck = payout({ state: "stuck", stuckAt: "2026-12-10T09:00:00.000Z" });
    const r = retryPayout(run(stuck), "p1", "mobile-money-simulated", ["swift-simulated", "mobile-money-simulated"], by, at);
    expect(r.ok && [r.payout.reference, r.payout.route, r.payout.state, r.payout.stuckAt, r.payout.attempts?.[0].outcome]).toEqual(["PO-0007", "mobile-money-simulated", "planned", undefined, "stuck"]);
    // The next pay-out sends it as usual.
    if (!r.ok) return;
    const paid = payOutRun(r.run, secret, at).run.payouts[0];
    expect([paid.state, paid.reference, paid.route]).toEqual(["paid_out", "PO-0007", "mobile-money-simulated"]);
  });

  it("refuses to retry payouts that did not fail or get stuck, and routes the recipient's details do not allow", () => {
    expect(retryPayout(run(payout({ state: "paid_out" })), "p1", "swift-simulated", ["swift-simulated"], by, at)).toEqual({ ok: false, reason: "not_retryable" });
    expect(retryPayout(run(payout({ state: "failed" })), "p1", "wallet-testnet-simulated", ["swift-simulated"], by, at)).toEqual({ ok: false, reason: "route_not_available" });
    expect(retryPayout(run(payout({ state: "failed" })), "nope", "swift-simulated", ["swift-simulated"], by, at)).toEqual({ ok: false, reason: "not_found" });
  });

  it("has every label", () => {
    expect(en.Runs.states.stuck).toBe("Stuck at provider");
    for (const n of ["retried", "moved", "retry_insufficient", "retry_not_possible"]) expect(en.Runs.notices).toHaveProperty(n);
  });
});
