import { describe, expect, it } from "vitest";
import { createFixtureBatchProvider } from "./batch-provider";
import { reconcileBatch, reconcileRun, sortForReview } from "./reconcile";

describe("reconciliation (T2-S1a)", () => {
  it("shows BAT-0006 as a break and BAT-0016 as matched", async () => {
    const batches = await createFixtureBatchProvider().listAll();
    const lines = batches.map(reconcileBatch);
    expect(lines.find((l) => l.id === "BAT-0006")).toMatchObject({
      paymentSideCents: 1_214_77,
      payoutSideCents: 0,
      state: "break",
      reason: "rail_failed",
    });
    expect(lines.find((l) => l.id === "BAT-0016")).toMatchObject({
      paymentSideCents: 218_21,
      payoutSideCents: 218_21,
      differenceCents: 0,
      state: "matched",
    });
    const sorted = sortForReview(lines);
    expect(sorted[0]?.state).toBe("break");
    expect(sorted.at(-1)?.state).toBe("matched");
  });

  it("reconciles runs made in the tool", () => {
    const run = { id: "RUN-1", ngoId: "NGO-001", createdAt: "2026-11-22T10:00:00Z", totalCents: 150_00 };
    const p = (state: "planned" | "delivered" | "confirmed" | "failed", disputed = false) => ({
      amountCents: 50_00,
      state,
      cashOutChannel: "voucher" as const,
      disputed,
    });
    expect(reconcileRun(run, [p("confirmed"), p("delivered"), p("confirmed")])).toMatchObject({ state: "matched", differenceCents: 0 });
    expect(reconcileRun(run, [p("confirmed"), p("planned"), p("planned")])).toMatchObject({ state: "pending", reason: "not_yet_sent" });
    expect(reconcileRun(run, [p("confirmed"), p("failed", true), p("confirmed")])).toMatchObject({
      state: "break",
      reason: "recipient_disputed",
      differenceCents: 50_00,
    });
  });
});
