import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { createJsonFileStore } from "@/lib/store/json-file-store";
import { balanceCents, MAX_TOP_UP_CENTS, nextReference, parseEuroAmount } from "./ledger";
import { createStorePotRepository } from "./repository";

describe("US-02 amounts", () => {
  it("reads US-style euro amounts into cents", () => {
    expect(parseEuroAmount("10000")).toEqual({ ok: true, cents: 1_000_000 });
    expect(parseEuroAmount("10,000")).toEqual({ ok: true, cents: 1_000_000 });
    expect(parseEuroAmount("€ 2,500.5")).toEqual({ ok: true, cents: 250_050 });
    expect(parseEuroAmount("0.07")).toEqual({ ok: true, cents: 7 });
  });
  it("refuses empty, malformed, zero, negative and too large amounts", () => {
    expect(parseEuroAmount(" ")).toEqual({ ok: false, problem: "amount_missing" });
    for (const bad of ["ten", "10.123", "1,00", "10.000,50", "1e5"]) {
      expect(parseEuroAmount(bad)).toEqual({ ok: false, problem: "amount_invalid" });
    }
    expect(parseEuroAmount("0")).toEqual({ ok: false, problem: "amount_not_positive" });
    expect(parseEuroAmount("-50")).toEqual({ ok: false, problem: "amount_not_positive" });
    expect(parseEuroAmount("1,000,000.01")).toEqual({ ok: false, problem: "amount_too_large" });
    expect(parseEuroAmount("1,000,000")).toEqual({ ok: true, cents: MAX_TOP_UP_CENTS });
  });
  it("numbers references per kind", () => {
    expect(nextReference([], "top-up")).toBe("TOPUP-0001");
  });
});

describe("US-02 pot", () => {
  let dir: string;
  beforeEach(async () => {
    dir = await mkdtemp(path.join(tmpdir(), "oc-pot-"));
  });
  afterEach(async () => {
    await rm(dir, { recursive: true, force: true });
  });

  it("given a simulated top-up of €10,000, shows the balance and the movement with its reference", async () => {
    const pot = createStorePotRepository(createJsonFileStore(dir), "fundraiser-a");
    await pot.addTopUp(1_000_000, "staff-a", new Date("2026-12-08T10:00:00Z"));

    const movements = await pot.movements();
    expect(balanceCents(movements)).toBe(1_000_000);
    expect(movements).toEqual([
      expect.objectContaining({ kind: "top-up", amountCents: 1_000_000, reference: "TOPUP-0001", createdBy: "staff-a", simulated: true }),
    ]);
  });

  it("lists movements newest first, each with its own reference, and sums them", async () => {
    const pot = createStorePotRepository(createJsonFileStore(dir), "fundraiser-a");
    await Promise.all([pot.addTopUp(100, "staff-a", new Date()), pot.addTopUp(250, "staff-a", new Date())]);
    await pot.addTopUp(5, "staff-a", new Date());
    const movements = await pot.movements();
    expect(movements.map((m) => m.reference)).toEqual(["TOPUP-0003", "TOPUP-0002", "TOPUP-0001"]);
    expect(balanceCents(movements)).toBe(355);
  });

  it("keeps fundraiser B's pot apart from A's (US-01)", async () => {
    const store = createJsonFileStore(dir);
    await createStorePotRepository(store, "fundraiser-a").addTopUp(1_000_000, "staff-a", new Date());
    expect(await createStorePotRepository(store, "fundraiser-b").movements()).toEqual([]);
  });

  it("refuses a non-positive or fractional amount at the storage boundary", async () => {
    const pot = createStorePotRepository(createJsonFileStore(dir), "fundraiser-a");
    await expect(pot.addTopUp(0, "staff-a", new Date())).rejects.toThrow();
    await expect(pot.addTopUp(1.5, "staff-a", new Date())).rejects.toThrow();
    expect(await pot.movements()).toEqual([]);
  });
});
