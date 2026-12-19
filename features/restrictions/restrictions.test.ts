import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { can } from "@/features/auth/roles";
import { createStorePayoutRunRepository } from "@/features/payout-runs/repository";
import { payOutRun, reservedCents, runTotalCents } from "@/features/payout-runs/run";
import { countryName, isKnownCountry, type Recipient } from "@/features/recipients/recipient";
import { createStoreRecipientRepository } from "@/features/recipients/repository";
import { createJsonFileStore } from "@/lib/store/json-file-store";
import en from "@/messages/en.json";
import { findBlocks, FIXED_ENTRIES, normalize, validateEntry, type RestrictionEntry } from "./lists";
import { createStoreRestrictionRepository } from "./repository";

const IBAN_AT = "AT611904300234573201";
const at = new Date("2026-12-17T10:00:00Z");

function recipient(over: Partial<Recipient>): Recipient {
  return {
    id: over.name ?? "r",
    name: "Jonas Berger",
    country: "AT",
    method: "bank",
    iban: IBAN_AT,
    status: "active",
    verifiedAt: at.toISOString(),
    verifiedBy: "staff-a",
    createdAt: at.toISOString(),
    updatedAt: at.toISOString(),
    ...over,
  };
}

const check = (r: Recipient, own: RestrictionEntry[] = []) => findBlocks(r, [...FIXED_ENTRIES, ...own], countryName);

describe("US-05 restriction check", () => {
  it("lets a verified recipient on no list through", () => {
    expect(check(recipient({}))).toEqual([]);
  });

  it("blocks an unverified recipient with a plain reason", () => {
    const blocks = check(recipient({ verifiedAt: undefined }));
    expect(blocks).toEqual([{ source: "verification", match: "", reason: "The recipient has not been verified yet." }]);
  });

  it("blocks by country, region and name on the legal and OC policy lists", () => {
    expect(check(recipient({ country: "KP" }))[0]).toMatchObject({ source: "legal", match: "Country North Korea" });
    expect(check(recipient({ country: "UA", region: " crimea " }))[0]).toMatchObject({ source: "legal", match: "Region Crimea, Ukraine" });
    expect(check(recipient({ country: "UA", region: "Lviv" }))).toEqual([]);
    expect(check(recipient({ name: "test  sanctioned-person" }))[0]).toMatchObject({ source: "legal" });
    expect(check(recipient({ name: "Test Excluded Partner" }))[0]).toMatchObject({ source: "oc_policy" });
  });

  it("applies the fundraiser's own list and names every list that matched", () => {
    const own: RestrictionEntry[] = [{ id: "o1", list: "own", kind: "country", country: "AT", reason: "Board decision." }];
    const blocks = check(recipient({ verifiedAt: undefined }), own);
    expect(blocks.map((b) => b.source)).toEqual(["verification", "own"]);
    expect(blocks[1].reason).toBe("Board decision.");
  });

  it("matches names without case, accents or punctuation", () => {
    expect(normalize("  Zoë  O'Brien ")).toBe(normalize("zoe o brien"));
  });

  it("validates own-list entries", () => {
    expect(validateEntry({ kind: "region", country: "ua", region: "Donetsk", reason: "x", category: "other" }, isKnownCountry)).toEqual({
      ok: true,
      entry: { kind: "region", country: "UA", region: "Donetsk", reason: "x", category: "other" },
    });
    expect(validateEntry({ kind: "name", name: "", reason: "" }, isKnownCountry)).toEqual({ ok: false, problems: ["name_missing", "category_missing"] });
    expect(validateEntry({ kind: "country", country: "ZZ", reason: "x", category: "other" }, isKnownCountry)).toEqual({ ok: false, problems: ["country_unknown"] });
  });

  it("has a message for every list, problem, state and notice", () => {
    for (const s of ["verification", "legal", "oc_policy", "own"]) expect(en.Restrictions.sources).toHaveProperty(s);
    for (const p of ["kind_invalid", "country_missing", "country_unknown", "region_missing", "name_missing", "category_missing"]) {
      expect(en.Restrictions.problems).toHaveProperty(p);
    }
    expect(en.Runs.states).toHaveProperty("blocked");
    expect(en.Runs.refusals).toHaveProperty("all_blocked");
    expect(en.Runs.notices).toHaveProperty("paid_out_some_blocked");
  });

  it("lets approvers and administrators verify, and only administrators edit the own list", () => {
    expect([can("administrator", "verify_recipients"), can("approver", "verify_recipients"), can("planner", "verify_recipients")]).toEqual([true, true, false]);
    expect([can("administrator", "manage_restrictions"), can("approver", "manage_restrictions")]).toEqual([true, false]);
  });

  it("checks permissions in the server actions", async () => {
    const restrictions = await readFile(path.join(__dirname, "actions.ts"), "utf8");
    expect(restrictions.match(/"manage_restrictions"\)/g)).toHaveLength(3);
    const recipients = await readFile(path.join(__dirname, "../recipients/actions.ts"), "utf8");
    expect(recipients).toContain('requireStaff(locale, back, "verify_recipients")');
  });
});

describe("US-05 runs with blocked payouts", () => {
  let dir: string;
  beforeEach(async () => {
    dir = await mkdtemp(path.join(tmpdir(), "oc-restrict-"));
  });
  afterEach(async () => {
    await rm(dir, { recursive: true, force: true });
  });

  it("blocks the restricted payout with its reason and plans the rest", async () => {
    const store = createJsonFileStore(dir);
    const runs = createStorePayoutRunRepository(store, "fundraiser-a");
    const ok = recipient({ id: "r1", name: "Jonas Berger" });
    const unverified = recipient({ id: "r2", name: "Lena Vogel", verifiedAt: undefined });
    const crimea = recipient({ id: "r3", name: "Olena Shevchenko", country: "UA", region: "Crimea" });
    const result = await runs.create([ok, unverified, crimea], 50_000, 100_000, "staff-a", at, (r) => check(r));
    if (!result.ok) throw new Error(result.refusal.reason);
    expect(result.run.payouts.map((p) => p.state)).toEqual(["planned", "blocked", "blocked"]);
    expect(result.run.payouts[2].blocks?.[0]).toMatchObject({ source: "legal", match: "Region Crimea, Ukraine" });
    // Only the allowed payout holds money: €500 of a €1,000 pot is enough.
    expect(runTotalCents(result.run)).toBe(50_000);
    expect(reservedCents([result.run])).toBe(50_000);
  });

  it("refuses a run where every payout is blocked", async () => {
    const runs = createStorePayoutRunRepository(createJsonFileStore(dir), "fundraiser-a");
    const result = await runs.create([recipient({ verifiedAt: undefined })], 50_000, 100_000, "staff-a", at, (r) => check(r));
    expect(result).toEqual({ ok: false, refusal: { reason: "all_blocked" } });
  });

  it("checks again at pay-out and blocks a payout restricted since planning", async () => {
    const runs = createStorePayoutRunRepository(createJsonFileStore(dir), "fundraiser-a");
    const result = await runs.create([recipient({ id: "r1" }), recipient({ id: "r2", name: "Lena Vogel" })], 50_000, 100_000, "staff-a", at, (r) => check(r));
    if (!result.ok) throw new Error("expected a run");
    const [first, second] = result.run.payouts;
    const late = [{ source: "own" as const, match: "Name Lena Vogel", reason: "Added after planning." }];
    const secrets = new Map([[first.id, { token: "t", code: "ABCDEF" }]]);
    const outcome = payOutRun(result.run, secrets, at, new Map([[second.id, late]]));
    expect(outcome.paid.map((p) => p.id)).toEqual([first.id]);
    expect(outcome.blocked).toMatchObject([{ id: second.id, state: "blocked", blocks: late }]);
  });

  it("starts recipients unverified, keeps verification on edits, and clears it when the account changes", async () => {
    const repo = createStoreRecipientRepository(createJsonFileStore(dir), "fundraiser-a");
    const [added] = await repo.add([{ name: "Jonas Berger", country: "AT", method: "bank", iban: IBAN_AT }], at);
    expect(added.verifiedAt).toBeUndefined();
    expect(await repo.verify(added.id, "staff-a", at)).toBe(true);
    const renamed = await repo.update(added.id, { name: "Jonas M. Berger", country: "AT", region: "Tyrol", method: "bank", iban: IBAN_AT }, "staff-a", at);
    expect(renamed).toMatchObject({ verifiedBy: "staff-a", region: "Tyrol" });
    const moved = await repo.update(added.id, { name: "Jonas M. Berger", country: "AT", method: "wallet", walletAddress: "0x52908400098527886E0F7030069857D2E4169EE7" }, "staff-a", at);
    expect(moved?.verifiedAt).toBeUndefined();
  });

  it("keeps each fundraiser's own list apart", async () => {
    const store = createJsonFileStore(dir);
    await createStoreRestrictionRepository(store, "fundraiser-a").add({ kind: "country", country: "AT", reason: "x", category: "other" }, "staff-a", at);
    expect(await createStoreRestrictionRepository(store, "fundraiser-b").own()).toEqual([]);
    expect((await createStoreRestrictionRepository(store, "fundraiser-a").all()).length).toBe(FIXED_ENTRIES.length + 1);
  });
});
