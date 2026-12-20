import { describe, expect, it } from "vitest";
import en from "@/messages/en.json";
import { buildRunReport, reportCsv } from "./report";
import { payOutRun, type PayoutRoute, type PayoutRun, type PayoutState } from "./run";
import { settle } from "./settlement";

const run = (payouts: [PayoutRoute, number, PayoutState][]): PayoutRun => ({
  id: "run-1",
  reference: "RUN-0001",
  amountEachCents: 0,
  createdAt: "2026-12-01T10:00:00Z",
  createdBy: "staff-a",
  payouts: payouts.map(([route, cents, state], i) => ({
    id: `p${i}`,
    reference: `PO-000${i + 1}`,
    recipientId: `abcdef12-${i}`,
    recipientName: "Secret Name",
    amountCents: cents,
    route,
    state,
  })),
});

describe("US-10 simulated fees and rates", () => {
  it("deducts a flat SEPA fee and a 1% wallet fee (at least 10 cents), converting the wallet at 1.0850", () => {
    expect(settle("sepa-simulated", 50_000)).toEqual({ sentCents: 50_000, feeCents: 35, rate: 10_000, currency: "EUR", landedMinor: 49_965 });
    expect(settle("wallet-testnet-simulated", 10_000)).toEqual({ sentCents: 10_000, feeCents: 100, rate: 10_850, currency: "USDC", landedMinor: 10_742 });
    // 333 cents: 1% = 3.33 → min fee 10; (323 × 1.085) = 350.455 → 350
    expect(settle("wallet-testnet-simulated", 333)).toMatchObject({ feeCents: 10, landedMinor: 350 });
    // A fee never exceeds what was sent.
    expect(settle("sepa-simulated", 20)).toMatchObject({ feeCents: 20, landedMinor: 0 });
  });

  it("fixes the settlement on the payout when it is paid out", () => {
    const out = payOutRun(run([["wallet-testnet-simulated", 10_000, "planned"]]), new Map([["p0", { token: "t", code: "1" }]]), new Date());
    expect(out.paid[0].settlement).toEqual(settle("wallet-testnet-simulated", 10_000));
  });
});

describe("US-10 closing report", () => {
  const r = run([
    ["sepa-simulated", 50_000, "confirmed"],
    ["wallet-testnet-simulated", 33_333, "paid_out"],
    ["sepa-simulated", 50_000, "failed"],
    ["sepa-simulated", 50_000, "blocked"],
  ]);

  it("shows sent, fee, rate, landed, route and proof per payout, with totals that sum to the cent", () => {
    const report = buildRunReport(r);
    expect(report.status).toBe("provisional");
    expect(report.lines.map((l) => [l.payoutReference, l.sentCents, l.feeCents, l.landedMinor, l.currency, l.proof])).toEqual([
      ["PO-0001", 50_000, 35, 49_965, "EUR", "provider_report_and_confirmation"],
      ["PO-0002", 33_333, 333, 35_805, "USDC", "provider_report"],
      ["PO-0003", 0, 0, 0, null, "none"],
      ["PO-0004", 0, 0, 0, null, "none"],
    ]);
    expect(report.totals).toEqual({ sentCents: 83_333, feeCents: 368, landed: { EUR: 49_965, USDC: 35_805 } });
    expect(report.totals.sentCents).toBe(report.lines.reduce((s, l) => s + l.sentCents, 0));
  });

  it("is final only when every paid payout is confirmed", () => {
    expect(buildRunReport(run([["sepa-simulated", 100, "confirmed"], ["sepa-simulated", 100, "failed"]])).status).toBe("final");
    expect(buildRunReport(run([["sepa-simulated", 100, "planned"]])).status).toBe("not_paid_out");
  });

  it("exports CSV with dot decimals, one line per payout plus totals per currency, without names", () => {
    const csv = reportCsv(buildRunReport(r));
    const lines = csv.trim().split("\n");
    expect(lines[0]).toBe("run,payout,recipient_id,route,state,sent_eur,fee_eur,rate,landed_amount,landed_currency,proof");
    expect(lines[1]).toBe("RUN-0001,PO-0001,abcdef12,sepa-simulated,confirmed,500.00,0.35,1.0000,499.65,EUR,provider_report_and_confirmation");
    expect(lines[2]).toBe("RUN-0001,PO-0002,abcdef12,wallet-testnet-simulated,paid_out,333.33,3.33,1.0850,358.05,USDC,provider_report");
    expect(lines.slice(-2)).toEqual(["RUN-0001,TOTAL,,,provisional,833.33,3.68,,499.65,EUR,", "RUN-0001,TOTAL,,,provisional,,,,358.05,USDC,"]);
    expect(csv).not.toContain("Secret Name");
    for (const k of ["none", "provider_report", "provider_report_and_confirmation"]) expect(en.Report.proof).toHaveProperty(k);
  });
});
