import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { traceDonation } from "@/features/donations/trace";
import type { PayoutRun } from "@/features/payout-runs/run";
import { createJsonFileStore } from "@/lib/store/json-file-store";
import en from "@/messages/en.json";
import { balanceCents, DIRECT_USE_CATEGORIES, parseDirectUse, type Movement } from "./ledger";
import { createStorePotRepository } from "./repository";

const at = new Date("2026-12-20T10:00:00Z");
const use = { category: "relief_supplies" as const, note: "Blankets", usedOn: "2026-12-19" };
const receipt = { id: "r1", name: "r.pdf", type: "application/pdf", size: 9, sha256: "ab", uploadedAt: at.toISOString(), uploadedByName: "Dee" };

describe("US-25 direct use by the fundraiser", () => {
  let dir: string;
  beforeEach(async () => {
    dir = await mkdtemp(path.join(tmpdir(), "oc-direct-"));
  });
  afterEach(async () => {
    await rm(dir, { recursive: true, force: true });
  });

  it("checks amount, purpose category, date (not in the future) and note", () => {
    expect(parseDirectUse({ amount: "250", category: "food", usedOn: "2026-12-20", note: "  rice  " }, "2026-12-20")).toEqual({
      ok: true,
      cents: 25_000,
      use: { category: "food", note: "rice", usedOn: "2026-12-20" },
    });
    const bad = parseDirectUse({ amount: "", category: "yachts", usedOn: "2026-12-21", note: "x".repeat(201) }, "2026-12-20");
    expect(!bad.ok && bad.problems).toEqual(["amount_missing", "category_invalid", "date_in_future", "note_too_long"]);
    expect(DIRECT_USE_CATEGORIES.every((c) => c in en.Pot.direct.categories && c in en.Donation.categories)).toBe(true);
  });

  it("lowers the pot balance, gets a USE- reference, refuses more than is available, and takes the receipt later", async () => {
    const pot = createStorePotRepository(createJsonFileStore(dir), "fundraiser-a");
    await pot.addTopUp(100_000, "staff-a", at);
    const available = (m: Movement[]) => balanceCents(m) - 30_000; // e.g. €300 reserved
    expect(await pot.addDirectUse(80_000, use, "staff-a", at, available)).toBeNull();
    const added = (await pot.addDirectUse(25_000, use, "staff-a", at, available))!;
    expect(added).toMatchObject({ kind: "direct-use", amountCents: -25_000, reference: "USE-0001", directUse: use });
    expect(balanceCents(await pot.movements())).toBe(75_000);
    expect((await pot.attachReceipt("USE-0001", receipt))?.directUse?.receipt).toEqual(receipt);
    expect(await pot.attachReceipt("USE-0001", receipt)).toBeNull(); // only once
    expect(await pot.attachReceipt("USE-0099", receipt)).toBeNull();
  });

  it("shows donors the direct use their gift paid for: receipt on file, or no evidence yet", () => {
    const m = (over: Partial<Movement>): Movement => ({ id: over.reference!, kind: "top-up", amountCents: 0, reference: "", createdAt: "", createdBy: "x", simulated: true, ...over });
    const movements = [
      m({ kind: "donation", amountCents: 10_000, reference: "DON-0001", createdAt: "2026-12-01T00:00:00Z" }),
      m({ kind: "donation", amountCents: 10_000, reference: "DON-0002", createdAt: "2026-12-02T00:00:00Z" }),
      m({ kind: "direct-use", amountCents: -6_000, reference: "USE-0001", createdAt: "2026-12-03T00:00:00Z", directUse: { ...use, receipt } }),
      m({ kind: "direct-use", amountCents: -8_000, reference: "USE-0002", createdAt: "2026-12-05T00:00:00Z", directUse: use }),
    ];
    const run = { reference: "RUN-0001", createdAt: "2026-12-04T00:00:00Z", payouts: [{ reference: "PO-0001", recipientId: "abcdef123", amountCents: 5_000, state: "confirmed" }] } as PayoutRun;
    // First in, first out across both kinds of spending, in the order they happened: USE-0001 6,000, PO-0001 5,000, USE-0002 8,000.
    const first = traceDonation("DON-0001", movements, [run])!;
    expect(first.directUses).toEqual([{ reference: "USE-0001", category: "relief_supplies", usedOn: "2026-12-19", cents: 6_000, receiptOnFile: true }]);
    expect(first.payouts.map((p) => [p.payoutReference, p.cents])).toEqual([["PO-0001", 4_000]]);
    expect(first.provenCents).toBe(10_000);
    const second = traceDonation("DON-0002", movements, [run])!;
    expect(second.payouts.map((p) => p.cents)).toEqual([1_000]);
    expect(second.directUses.map((u) => [u.reference, u.cents, u.receiptOnFile])).toEqual([["USE-0002", 8_000, false]]);
    expect([second.inPotCents, second.provenCents]).toEqual([1_000, 1_000]);
    expect(en.Donation.directReceipt).toBe("Used directly by the fundraiser, receipt on file");
    expect(en.Donation.directNoEvidence).toBe("No evidence yet");
  });

  it("lets only administrators and approvers record and attach; receipts stay with staff", async () => {
    const actions = await readFile(path.join(__dirname, "direct-use-actions.ts"), "utf8");
    expect(actions.match(/requireStaff\(await getLocale\(\), "\/pot", "pay_out"\)/g)).toHaveLength(2);
    const route = await readFile(path.join(__dirname, "../../app/[locale]/(cockpit)/pot/receipts/[reference]/route.ts"), "utf8");
    expect(route).toMatch(/requireStaff\(locale, "\/pot"\)/);
  });
});
