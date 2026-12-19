import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { createStorePayoutRunRepository } from "@/features/payout-runs/repository";
import { toProofPayout } from "@/features/proof/proof";
import { countryName, isKnownCountry, type Recipient } from "@/features/recipients/recipient";
import { createJsonFileStore } from "@/lib/store/json-file-store";
import en from "@/messages/en.json";
import { findBlocks, FIXED_ENTRIES, REASON_CATEGORIES, validateEntry } from "./lists";
import { createStoreRestrictionRepository } from "./repository";

const at = new Date("2026-12-20T10:00:00Z");
const jonas: Recipient = {
  id: "r1",
  name: "Jonas Berger",
  country: "AT",
  method: "bank",
  iban: "AT611904300234573201",
  status: "active",
  verifiedAt: at.toISOString(),
  createdAt: at.toISOString(),
  updatedAt: at.toISOString(),
};

describe("US-23 our organization's restriction list", () => {
  let dir: string;
  beforeEach(async () => {
    dir = await mkdtemp(path.join(tmpdir(), "oc-own-"));
  });
  afterEach(async () => {
    await rm(dir, { recursive: true, force: true });
  });

  it("blocks the payout with the exact wording and the reason category", async () => {
    const store = createJsonFileStore(dir);
    const own = createStoreRestrictionRepository(store, "fundraiser-a");
    await own.add({ kind: "name", name: "Jonas Berger", country: "AT", reason: "", category: "no_longer_partner" }, "staff-a", at);
    const entries = await own.all();
    const runs = createStorePayoutRunRepository(store, "fundraiser-a");
    const other = { ...jonas, id: "r2", name: "Lena Vogel" };
    const result = await runs.create([jonas, other], 50_000, 100_000, "staff-a", at, (r) => findBlocks(r, entries, countryName));
    if (!result.ok) throw new Error(result.refusal.reason);
    const [blocked, planned] = result.run.payouts;
    expect(planned.state).toBe("planned");
    expect(blocked).toMatchObject({ state: "blocked", blocks: [{ source: "own", category: "no_longer_partner", match: "Name Jonas Berger, Austria" }] });
    expect(en.Restrictions.sources.own).toBe("On your organization's restriction list");
    expect(en.Restrictions.categories.no_longer_partner).toBe("No longer working with us");
  });

  it("records who added each entry and when", async () => {
    const own = createStoreRestrictionRepository(createJsonFileStore(dir), "fundraiser-a");
    const entry = await own.add({ kind: "country", country: "AT", reason: "", category: "other" }, "staff-a", at);
    expect(entry).toMatchObject({ list: "own", addedBy: "staff-a", addedAt: at.toISOString() });
  });

  it("is visible only inside the organization", async () => {
    const store = createJsonFileStore(dir);
    await createStoreRestrictionRepository(store, "fundraiser-a").add({ kind: "name", name: "Jonas Berger", reason: "", category: "other" }, "staff-a", at);
    const b = createStoreRestrictionRepository(store, "fundraiser-b");
    expect(await b.own()).toEqual([]);
    expect(findBlocks(jonas, await b.all(), countryName)).toEqual([]);
    // Donors never see a blocked payout, so the list does not leak through proof links (US-14).
    expect(toProofPayout({ id: "p", reference: "PO-1", recipientId: "r1", recipientName: "x", amountCents: 1, route: "sepa-simulated", state: "blocked" }, jonas)).toBeNull();
    // The page and actions are staff-only; editing is for administrators.
    const page = await readFile(path.join(__dirname, "../../app/[locale]/(cockpit)/restrictions/page.tsx"), "utf8");
    expect(page).toContain('requireStaff(locale, "/restrictions")');
    const actions = await readFile(path.join(__dirname, "actions.ts"), "utf8");
    expect(actions.match(/"manage_restrictions"\)/g)).toHaveLength(3);
  });

  it("requires a reason category; details are optional; older entries count as other", () => {
    expect(validateEntry({ kind: "country", country: "AT", reason: "" }, isKnownCountry)).toEqual({ ok: false, problems: ["category_missing"] });
    expect(validateEntry({ kind: "country", country: "AT", category: "safeguarding" }, isKnownCountry).ok).toBe(true);
    const old = [{ id: "o", list: "own" as const, kind: "country" as const, country: "AT", reason: "Old entry" }];
    expect(findBlocks(jonas, old, countryName)[0].category).toBe("other");
    expect(findBlocks({ ...jonas, country: "KP" }, FIXED_ENTRIES, countryName)[0].category).toBeUndefined();
    for (const c of REASON_CATEGORIES) expect(en.Restrictions.categories).toHaveProperty(c);
  });
});
