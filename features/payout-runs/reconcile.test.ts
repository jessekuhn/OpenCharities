import { describe, expect, it } from "vitest";
import en from "@/messages/en.json";
import { recordPhoneCheck } from "./proof-changes";
import { CALL_OUTCOMES, proofKinds } from "./proofs";
import { canRedraw, drawSample, reconcile, sampledPayouts, sampleSize } from "./reconcile";
import type { Payout, PayoutRun } from "./run";

const at = new Date("2026-12-20T10:00:00Z");
const payout = (i: number, state: Payout["state"]): Payout => ({
  id: `p${i}`, reference: `PO-${String(i).padStart(4, "0")}`, recipientId: `r${i}`, recipientName: `R${i}`, amountCents: 5_000, route: "sepa-simulated", state,
  ...(state === "paid_out" || state === "confirmed" ? { paidOutAt: "2026-12-18T09:00:00.000Z" } : {}),
});
// 20 sent payouts, 17 confirmed; plus one failed that is not reconciled.
const run: PayoutRun = {
  id: "run1", reference: "RUN-0001", amountEachCents: 5_000, createdAt: at.toISOString(), createdBy: "staff-a",
  payouts: [...Array.from({ length: 20 }, (_, i) => payout(i + 1, i < 17 ? "confirmed" : "paid_out")), payout(21, "failed")],
};
const first = (n: number) => 0 * n; // always picks the first remaining: deterministic

describe("US-11 reconciliation and phone-check sample", () => {
  it("with 20 sent payouts and 17 confirmations: 17 matched, 3 awaiting confirmation, listed separately", () => {
    const r = reconcile(run);
    expect([r.matched.length, r.awaiting.length, r.notSent.length]).toEqual([17, 3, 1]);
    expect(r.awaiting.map((p) => p.reference)).toEqual(["PO-0018", "PO-0019", "PO-0020"]);
  });

  it("proposes 10% of the sent payouts, at least 3, never more than there are", () => {
    expect([sampleSize(20), sampleSize(45), sampleSize(2), sampleSize(0)]).toEqual([3, 5, 2, 0]);
  });

  it("draws the sample at random from every sent payout, matched or awaiting, never from unsent ones", () => {
    const seen = new Set<string>();
    for (let seed = 0; seed < 50; seed++) {
      let x = seed;
      const rng = (n: number) => (x = (x * 7 + 3) % 101) % n;
      const drawn = drawSample(run, rng, "Alex", at);
      if (!drawn.ok) throw new Error(drawn.reason);
      expect(drawn.run.sample?.payoutIds).toHaveLength(3);
      for (const id of drawn.run.sample!.payoutIds) seen.add(id);
    }
    expect(seen.has("p21")).toBe(false);
    expect(seen.size).toBeGreaterThan(10);
    expect(drawSample({ ...run, payouts: [payout(1, "planned")] }, first, "Alex", at)).toEqual({ ok: false, reason: "nothing_sent" });
  });

  it("records each call's result with name and time; the sample then stays fixed", () => {
    const drawn = drawSample(run, first, "Alex", at);
    if (!drawn.ok) throw new Error(drawn.reason);
    expect(canRedraw(drawn.run)).toBe(true);
    const [p] = sampledPayouts(drawn.run);
    const called = recordPhoneCheck(drawn.run, p.id, { at: at.toISOString(), byName: "Alex", note: "Partner confirmed", outcome: "received" })!;
    expect(called.payouts.find((x) => x.id === p.id)?.phoneCheck).toEqual({ at: at.toISOString(), byName: "Alex", note: "Partner confirmed", outcome: "received" });
    expect(canRedraw(called)).toBe(false);
    expect(drawSample(called, first, "Alex", at)).toEqual({ ok: false, reason: "calls_recorded" });
    // Once per payout.
    expect(recordPhoneCheck(called, p.id, { at: at.toISOString(), byName: "Alex", note: "", outcome: "not_reached" })).toBeNull();
  });

  it("only a call that heard the money arrived counts as proof of arrival", () => {
    const base = payout(18, "paid_out");
    const kinds = (outcome?: (typeof CALL_OUTCOMES)[number]) => proofKinds({ ...base, phoneCheck: { at: "", byName: "A", note: "n", ...(outcome ? { outcome } : {}) } });
    expect([kinds("received"), kinds("not_received"), kinds("not_reached"), kinds()].map((k) => k.includes("phone_sample"))).toEqual([true, false, false, true]);
  });

  it("has every label", () => {
    for (const o of CALL_OUTCOMES) expect(en.Reconcile.outcomes).toHaveProperty(o);
    expect(en.Reconcile.summary).toContain("awaiting confirmation");
  });
});
