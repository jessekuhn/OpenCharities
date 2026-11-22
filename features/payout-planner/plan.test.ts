import { describe, expect, it } from "vitest";
import type { Ngo } from "@/lib/oc-api";
import { createFixtureRecipientProvider } from "./fixture-provider";
import { buildPlan, errorField, parseAmountCents, parseRecipientIds, type PlanContext, type PlanResult } from "./plan";
import { PUBLISHED_RULES } from "./rules";

const ngo001: Ngo = {
  id: "NGO-001",
  name: "Test NGO Aurora Relief",
  country: "NL",
  kybStatus: "approved",
  contactEmail: "a@example.org",
  iban: "NL00TEST0000000001",
};
const ngo004: Ngo = { ...ngo001, id: "NGO-004", name: "Test NGO Dune Relief", kybStatus: "in_review" };

// Monday 16 November 2026, 10:00 in Windhoek (UTC+2).
const MONDAY_MORNING = new Date("2026-11-16T08:00:00Z");

async function context(overrides: Partial<PlanContext> = {}): Promise<PlanContext> {
  return {
    ngo: ngo001,
    recipients: await createFixtureRecipientProvider().listAll(),
    potBalanceCents: 2_500_00,
    now: MONDAY_MORNING,
    rules: PUBLISHED_RULES,
    newId: () => "abcdef123456",
    ...overrides,
  };
}

function plan(result: PlanResult) {
  if (!result.ok) throw new Error(`expected a plan, got ${result.error.code}`);
  return result.plan;
}

const recs = (from: number, to: number) =>
  Array.from({ length: to - from + 1 }, (_, i) => `REC-${String(from + i).padStart(3, "0")}`);

describe("buildPlan", () => {
  it("turns NGO-001's pot into three payouts grouped by channel (T2-M3 plan)", async () => {
    const p = plan(buildPlan({ ngoId: "NGO-001", recipientIds: recs(1, 3), amountPerRecipient: "50.00" }, await context()));
    expect(p.groups.map((g) => g.cashOutChannel)).toEqual(["cash_pickup", "bank_transfer", "voucher"]);
    const payouts = p.groups.flatMap((g) => g.payouts);
    expect(payouts).toHaveLength(3);
    for (const payout of payouts) {
      expect(payout).toMatchObject({ amountCents: 50_00, scheduledDate: "2026-11-16", deferredBy: null, state: "planned" });
    }
    expect(new Set(payouts.map((x) => x.reference)).size).toBe(3);
    expect(payouts[0]!.reference).toBe("RUN-20261116-ABCDEF-001");
    expect(p.totalCents).toBe(150_00);
    expect(p.remainingCents).toBe(2_350_00);
  });

  it("never exceeds the daily cap and names the cap on deferred payouts (T2-S2a)", async () => {
    const p = plan(buildPlan({ ngoId: "NGO-001", recipientIds: recs(1, 10), amountPerRecipient: "40" }, await context()));
    const payouts = p.groups.flatMap((g) => g.payouts);
    const perDay = new Map<string, number>();
    for (const x of payouts) perDay.set(x.scheduledDate, (perDay.get(x.scheduledDate) ?? 0) + x.amountCents);
    for (const total of perDay.values()) expect(total).toBeLessThanOrEqual(PUBLISHED_RULES.dailyCapCents);
    expect(p.days).toEqual(["2026-11-16", "2026-11-17"]);
    expect(p.deferredCount).toBe(5);
    expect(payouts.filter((x) => x.deferredBy === "cap")).toHaveLength(5);
  });

  it("moves a run planned after the cut-off to the next day", async () => {
    const afterCutOff = new Date("2026-11-16T14:30:00Z"); // 16:30 in Windhoek
    const p = plan(buildPlan({ ngoId: "NGO-001", recipientIds: recs(1, 2), amountPerRecipient: "10" }, await context({ now: afterCutOff })));
    for (const x of p.groups.flatMap((g) => g.payouts)) expect(x).toMatchObject({ scheduledDate: "2026-11-17", deferredBy: "cut_off" });
  });

  it("skips weekends and names the weekend when today is Saturday", async () => {
    const saturday = new Date("2026-11-21T08:00:00Z");
    const p = plan(buildPlan({ ngoId: "NGO-001", recipientIds: recs(1, 1), amountPerRecipient: "10" }, await context({ now: saturday })));
    expect(p.groups[0]!.payouts[0]).toMatchObject({ scheduledDate: "2026-11-23", deferredBy: "weekend" });
  });

  it("refuses an NGO whose KYB is not approved and names the state (T2-S2c)", async () => {
    const result = buildPlan({ ngoId: "NGO-004", recipientIds: recs(1, 3), amountPerRecipient: "50" }, await context({ ngo: ngo004 }));
    expect(result).toEqual({ ok: false, error: { code: "kyb_not_approved", ngoId: "NGO-004", kybStatus: "in_review" } });
  });

  it("refuses unknown recipients, bad amounts and empty or duplicate lists (T2-S2b)", async () => {
    const ctx = await context();
    const refuse = (recipientIds: string[], amount: string) =>
      buildPlan({ ngoId: "NGO-001", recipientIds, amountPerRecipient: amount }, ctx);
    expect(refuse(["REC-NONE"], "10.00")).toEqual({ ok: false, error: { code: "recipient_unknown", recipientIds: ["REC-NONE"] } });
    expect(refuse(["REC-001"], "0.00")).toEqual({ ok: false, error: { code: "amount_invalid" } });
    expect(refuse(["REC-001"], "-5")).toEqual({ ok: false, error: { code: "amount_invalid" } });
    expect(refuse(["REC-001"], "ten")).toEqual({ ok: false, error: { code: "amount_invalid" } });
    expect(refuse([], "10")).toEqual({ ok: false, error: { code: "no_recipients" } });
    expect(refuse(["REC-001", "REC-001"], "10")).toEqual({ ok: false, error: { code: "recipient_duplicate", recipientIds: ["REC-001"] } });
    expect(refuse(["REC-001"], "250")).toEqual({ ok: false, error: { code: "amount_over_cap", capCents: 200_00 } });
  });

  it("refuses single payouts above the maximum before the daily cap, and names the field", async () => {
    const ctx = await context();
    const over = buildPlan({ ngoId: "NGO-001", recipientIds: ["REC-001"], amountPerRecipient: "1000.01" }, ctx);
    expect(over).toEqual({ ok: false, error: { code: "amount_over_max", maxCents: 1_000_00 } });
    if (!over.ok) expect(errorField(over.error)).toBe("amount");
    const capped = buildPlan({ ngoId: "NGO-001", recipientIds: ["REC-001"], amountPerRecipient: "1000" }, ctx);
    expect(capped).toMatchObject({ ok: false, error: { code: "amount_over_cap" } });
  });

  it("asks for confirmation before a run above €1,000 and plans it once confirmed", async () => {
    const ctx = await context();
    const ids = Array.from({ length: 11 }, (_, i) => `REC-${String(i + 1).padStart(3, "0")}`);
    const request = { ngoId: "NGO-001", recipientIds: ids, amountPerRecipient: "100" };
    const unconfirmed = buildPlan(request, ctx);
    expect(unconfirmed).toEqual({ ok: false, error: { code: "confirmation_required", totalCents: 1_100_00, thresholdCents: 1_000_00 } });
    if (!unconfirmed.ok) expect(errorField(unconfirmed.error)).toBeNull();
    expect(buildPlan({ ...request, confirmedLargeRun: true }, ctx).ok).toBe(true);
    expect(buildPlan({ ...request, recipientIds: ids.slice(0, 10) }, ctx).ok).toBe(true);
  });

  it("refuses a run larger than the pot", async () => {
    const result = buildPlan(
      { ngoId: "NGO-001", recipientIds: recs(1, 3), amountPerRecipient: "50" },
      await context({ potBalanceCents: 100_00 }),
    );
    expect(result).toEqual({ ok: false, error: { code: "insufficient_funds", balanceCents: 100_00, neededCents: 150_00 } });
  });
});

describe("input parsing", () => {
  it("normalises recipient ids and amounts", () => {
    expect(parseRecipientIds(" rec-001, REC-002;REC-003\nrec-004 ")).toEqual(["REC-001", "REC-002", "REC-003", "REC-004"]);
    expect(parseAmountCents("50")).toBe(50_00);
    expect(parseAmountCents("50,5")).toBe(50_50);
    expect(parseAmountCents("0.01")).toBe(1);
    expect(parseAmountCents("1.234")).toBeNull();
    expect(parseAmountCents("")).toBeNull();
  });
});
