import { describe, expect, it } from "vitest";
import type { Movement } from "@/features/pot/ledger";
import type { PayoutRun } from "@/features/payout-runs/run";
import en from "@/messages/en.json";
import { buildDashboard } from "./figures";

const now = new Date("2026-12-30T12:00:00Z");
const move = (over: Partial<Movement>): Movement => ({ id: over.reference!, kind: "top-up", amountCents: 100_000, reference: "TOPUP-0001", createdAt: "2026-12-28T09:00:00Z", createdBy: "staff-a", simulated: true, ...over });
const payout = (n: number, over: object) => ({ id: `p${n}`, reference: `PO-000${n}`, recipientId: `r${n}`, recipientName: `R${n}`, amountCents: 10_000, route: "sepa-simulated", ...over });

const runs = [
  {
    id: "run-1", reference: "RUN-0001", amountEachCents: 10_000, createdAt: "2026-12-29T09:00:00Z", createdBy: "staff-a",
    payouts: [
      payout(1, { state: "confirmed", paidOutAt: "2026-12-29T10:00:00Z", confirmedAt: "2026-12-30T08:00:00Z" }),
      payout(2, { state: "paid_out", paidOutAt: "2026-12-29T10:00:00Z" }),
      payout(3, { state: "failed", failure: { code: "account_closed", at: "2026-12-29T10:00:00Z" } }),
      payout(4, { state: "stuck", stuckAt: "2026-12-29T10:00:00Z" }),
      payout(5, { state: "blocked" }),
    ],
  },
] as unknown as PayoutRun[];
const movements = [
  move({ reference: "TOPUP-0001" }),
  move({ reference: "DON-0001", kind: "donation", amountCents: 5_000, createdAt: "2026-12-30T09:00:00Z" }),
  move({ reference: "PO-0001", kind: "payout", amountCents: -10_000, createdAt: "2026-12-29T10:00:00Z" }),
  move({ reference: "PO-0002", kind: "payout", amountCents: -10_000, createdAt: "2026-12-29T10:00:00Z" }),
  move({ reference: "TOPUP-0000", amountCents: 1_000, createdAt: "2026-11-01T09:00:00Z" }),
];

describe("overview dashboard", () => {
  const d = buildDashboard(movements, runs, now);

  it("shows the balance, what is free, and where the money is", () => {
    expect([d.balanceCents, d.availableCents]).toEqual([86_000, 76_000]); // the stuck payout stays reserved
    expect(d.stages.map((s) => [s.stage, s.cents, s.payouts])).toEqual([["available", 76_000, 0], ["reserved", 10_000, 1], ["sent", 10_000, 1], ["confirmed", 10_000, 1]]);
  });

  it("counts failed and stuck payouts and open confirmations", () => {
    expect(d.attention.map((a) => a.payout.reference)).toEqual(["PO-0003", "PO-0004"]);
    expect(d.openConfirmations).toBe(1);
  });

  it("sums money in and out per day for 14 days, up to today", () => {
    expect(d.flow).toHaveLength(14);
    expect([d.flow[0].day, d.flow[13]]).toEqual(["2026-12-17", { day: "2026-12-30", inCents: 5_000, outCents: 0 }]);
    expect(d.flow[12]).toEqual({ day: "2026-12-29", inCents: 0, outCents: 20_000 });
  });

  it("lists what happened, newest first, a run's payouts as one entry", () => {
    expect(d.activity.slice(0, 2).map((a) => a.kind)).toEqual(["donation", "confirmed"]);
    expect(d.activity.filter((a) => a.kind === "run_paid")).toEqual([{ kind: "run_paid", at: "2026-12-29T10:00:00Z", reference: "RUN-0001", runId: "run-1", cents: 20_000, count: 2 }]);
    for (const a of d.activity) expect(en.Dashboard.activity).toHaveProperty([a.kind]);
  });
});
