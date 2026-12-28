import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { PUBLIC_ACTION_FILES } from "@/features/auth/guard";
import type { PayoutRun, PayoutState } from "@/features/payout-runs/run";
import type { Movement } from "@/features/pot/ledger";
import { createStorePotRepository } from "@/features/pot/repository";
import { createJsonFileStore } from "@/lib/store/json-file-store";
import en from "@/messages/en.json";
import { createStoreDonationLinkIndex } from "./links";
import { traceDonation } from "./trace";

const m = (reference: string, kind: Movement["kind"], euros: number, at: string): Movement => ({
  id: reference,
  kind,
  amountCents: euros * 100,
  reference,
  createdAt: at,
  createdBy: kind === "donation" ? "donor" : "staff-a",
  simulated: true,
});
const run = (reference: string, at: string, payouts: [string, number, PayoutState][]): PayoutRun => ({
  id: reference,
  reference,
  amountEachCents: 0,
  createdAt: at,
  createdBy: "staff-a",
  payouts: payouts.map(([ref, euros, state]) => ({
    id: ref,
    reference: ref,
    recipientId: `${ref.toLowerCase()}-recipient-uuid`,
    recipientName: "Secret Name",
    amountCents: euros * 100,
    route: "sepa-simulated",
    state,
  })),
});

describe("US-15 following a donation (first in, first out)", () => {
  const movements = [m("TOPUP-0001", "top-up", 100, "2026-12-01T10:00:00Z"), m("DON-0001", "donation", 50, "2026-12-02T10:00:00Z")];

  it("shows a payout stuck at the provider (US-09) as planned, and every state shown has a text", () => {
    const states: PayoutState[] = ["planned", "paid_out", "confirmed", "stuck"];
    const all = states.map((state, i): [string, number, PayoutState] => [`PO-${i}`, 10, state]);
    const t = traceDonation("DON-0001", [movements[1]], [run("RUN-0001", "2026-12-03T10:00:00Z", all)])!;
    expect(t.payouts.map((x) => x.state)).toEqual(["planned", "paid_out", "confirmed", "planned"]);
    for (const x of t.payouts) expect(en.Donation.states).toHaveProperty(x.state);
  });

  it("spends earlier money first, then traces the donation into concrete payouts with IDs only", () => {
    const runs = [
      run("RUN-0001", "2026-12-03T10:00:00Z", [
        ["PO-0001", 80, "confirmed"],
        ["PO-0002", 30, "paid_out"],
        ["PO-0003", 999, "blocked"],
      ]),
      run("RUN-0002", "2026-12-04T10:00:00Z", [["PO-0004", 25, "planned"]]),
    ];
    const t = traceDonation("DON-0001", movements, runs)!;
    // TOPUP covers PO-0001 (80) and 20 of PO-0002; the donation pays 10 of PO-0002 and 25 of PO-0004 (blocked skipped).
    expect(t.payouts).toEqual([
      { runReference: "RUN-0001", payoutReference: "PO-0002", recipientId: "po-0002-", cents: 1000, state: "paid_out", proofTypes: ["provider_report"] },
      { runReference: "RUN-0002", payoutReference: "PO-0004", recipientId: "po-0004-", cents: 2500, state: "planned", proofTypes: [] },
    ]);
    expect(t.inPotCents).toBe(1500);
    expect(t.provenCents).toBe(0);
    expect(JSON.stringify(t)).not.toContain("Secret Name");
  });

  it("counts only recipient-confirmed parts as proven", () => {
    const runs = [run("RUN-0001", "2026-12-03T10:00:00Z", [["PO-0001", 120, "confirmed"], ["PO-0002", 30, "paid_out"]])];
    const t = traceDonation("DON-0001", movements, runs)!;
    expect(t.payouts.map((p) => [p.payoutReference, p.cents])).toEqual([["PO-0001", 2000], ["PO-0002", 3000]]);
    expect(t.provenCents).toBe(2000);
    expect(t.inPotCents).toBe(0);
  });

  it("returns null for an unknown donation and never traces a top-up", () => {
    expect(traceDonation("DON-0009", movements, [])).toBeNull();
    expect(traceDonation("TOPUP-0001", movements, [])).toBeNull();
  });

  it("keeps the donate action public on purpose and has a message for every refusal", () => {
    expect(PUBLIC_ACTION_FILES).toContain("features/donations/actions.ts");
    for (const p of ["amount_missing", "amount_invalid", "amount_not_positive", "amount_too_large", "name_too_long", "not_test_mode", "account_inactive", "unknown_fundraiser"])
      expect(en.Donate.problems).toHaveProperty(p);
  });
});

describe("US-15 donations in storage", () => {
  let dir: string;
  beforeEach(async () => {
    dir = await mkdtemp(path.join(tmpdir(), "oc-don-"));
  });
  afterEach(async () => {
    await rm(dir, { recursive: true, force: true });
  });

  it("books donations with their own references and resolves the donor link", async () => {
    const store = createJsonFileStore(dir);
    const pot = createStorePotRepository(store, "fundraiser-a");
    await pot.addTopUp(10_000, "staff-a", new Date("2026-12-01T10:00:00Z"));
    const d = await pot.addDonation(5_000, "Mia", new Date("2026-12-02T10:00:00Z"));
    expect(d).toMatchObject({ kind: "donation", reference: "DON-0001", createdBy: "donor", donorName: "Mia" });
    expect((await pot.addDonation(100, "", new Date())).donorName).toBeUndefined();
    const links = createStoreDonationLinkIndex(store);
    const token = await links.issue({ fundraiserId: "fundraiser-a", reference: "DON-0001" });
    expect(await links.byToken(token)).toEqual({ fundraiserId: "fundraiser-a", reference: "DON-0001" });
    expect(await links.byToken("nope")).toBeNull();
    expect(await links.byToken("constructor")).toBeNull();
  });
});
