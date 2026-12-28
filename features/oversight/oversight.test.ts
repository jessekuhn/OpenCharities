import { readFile } from "node:fs/promises";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { payOutRun, runTotalCents, simulatedProviderFailure, type PayoutRun, type PayoutState } from "@/features/payout-runs/run";
import en from "@/messages/en.json";
import { summarize } from "./summary";

const run = (id: string, at: string, states: PayoutState[]): PayoutRun => ({
  id,
  reference: id.toUpperCase(),
  amountEachCents: 1000,
  createdAt: at,
  createdBy: "staff",
  payouts: states.map((state, i) => ({
    id: `${id}-${i}`,
    reference: `PO-${id}-${i}`,
    recipientId: `recipient-${i}-uuid-long`,
    recipientName: "Secret Name",
    amountCents: 1000,
    route: "sepa-simulated",
    state,
    ...(state === "failed" ? { failure: { code: "account_closed" as const, at } } : {}),
    ...(state === "blocked" ? { blocks: [{ source: "legal" as const, match: "Country KP", reason: "x" }], blockedAt: at } : {}),
  })),
});

describe("US-20 simulated provider failure", () => {
  it("rejects test details ending in 0000 only", () => {
    expect(simulatedProviderFailure({ method: "bank", iban: "DE32370400441234560000" })).toBe("account_closed");
    expect(simulatedProviderFailure({ method: "bank", iban: "DE89370400440532013000" })).toBeNull();
    expect(simulatedProviderFailure({ method: "wallet", walletAddress: "0xABC0000" })).toBe("wallet_rejected");
  });

  it("marks failed payouts at pay-out, without a link, and keeps them out of the run total", () => {
    const r = run("r1", "2026-12-01T10:00:00Z", ["planned", "planned"]);
    const secrets = new Map([["r1-0", { token: "t", code: "123456" }]]);
    const out = payOutRun(r, secrets, new Date("2026-12-02T10:00:00Z"), new Map(), new Map([["r1-1", "account_closed" as const]]));
    expect(out.paid.map((p) => p.id)).toEqual(["r1-0"]);
    expect(out.failed).toEqual([expect.objectContaining({ id: "r1-1", state: "failed", failure: { code: "account_closed", at: "2026-12-02T10:00:00.000Z" } })]);
    expect(out.failed[0].confirmToken).toBeUndefined();
    expect(runTotalCents(out.run)).toBe(1000);
    for (const code of ["account_closed", "wallet_rejected"]) expect(en.Runs.failures).toHaveProperty(code);
  });
});

describe("US-20 overview across fundraisers", () => {
  const data = [
    { fundraiserId: "fundraiser-a", runs: [run("a1", "2026-12-01T10:00:00Z", ["confirmed", "failed", "blocked"]), run("a2", "2026-12-03T10:00:00Z", ["paid_out"])] },
    { fundraiserId: "fundraiser-b", runs: [run("b1", "2026-12-02T10:00:00Z", ["blocked", "blocked"])] },
    { fundraiserId: "fundraiser-c", runs: [] },
  ];

  it("counts runs, failed and blocked payouts per fundraiser and in total", () => {
    const s = summarize(data);
    expect(s.rows.map((r) => [r.fundraiserId, r.runs, r.payouts, r.failed, r.blocked, r.paidCents])).toEqual([
      ["fundraiser-a", 2, 4, 1, 1, 2000],
      ["fundraiser-b", 1, 2, 0, 2, 0],
      ["fundraiser-c", 0, 0, 0, 0, 0],
    ]);
    expect(s.total).toMatchObject({ runs: 3, payouts: 6, failed: 1, blocked: 3, paidCents: 2000 });
  });

  it("counts and lists payouts stuck at the provider (US-09)", () => {
    const s = summarize([{ fundraiserId: "fundraiser-a", runs: [run("a9", "2026-12-01T10:00:00Z", ["stuck", "paid_out"])] }]);
    expect(s.total).toMatchObject({ payouts: 2, failed: 0, stuck: 1, blocked: 0, paidCents: 1000 });
    expect(s.runs[0].stuck).toBe(1);
    expect(s.problems.map((p) => [p.payoutReference, p.state])).toEqual([["PO-a9-0", "stuck"]]);
  });

  it("lists every failed and blocked payout with its run record, recipients by ID only", () => {
    const s = summarize(data);
    expect(s.problems.map((p) => [p.fundraiserId, p.runId, p.payoutReference, p.state])).toEqual([
      ["fundraiser-b", "b1", "PO-b1-0", "blocked"],
      ["fundraiser-b", "b1", "PO-b1-1", "blocked"],
      ["fundraiser-a", "a1", "PO-a1-1", "failed"],
      ["fundraiser-a", "a1", "PO-a1-2", "blocked"],
    ]);
    expect(s.runs.map((r) => r.runId)).toEqual(["a2", "b1", "a1"]);
    expect(JSON.stringify(s)).not.toContain("Secret Name");
    expect(s.problems[0].recipientId).toBe("recipien");
  });

  it("keeps the overview pages for OC admins only", async () => {
    const root = path.join(__dirname, "../../app/[locale]/(cockpit)/oversight");
    for (const f of ["page.tsx", "[fundraiserId]/[runId]/page.tsx"]) expect(await readFile(path.join(root, f), "utf8")).toMatch(/requireOcAdmin\(/);
  });
});
