import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { createStorePayoutRunRepository } from "@/features/payout-runs/repository";
import { countryName, type Recipient } from "@/features/recipients/recipient";
import { createJsonFileStore } from "@/lib/store/json-file-store";
import en from "@/messages/en.json";
import { isExceptionActive, validateException, type PolicyException } from "./exceptions";
import { createStoreExceptionRepository } from "./exceptions-repository";
import { checkRecipient, findBlocks, FIXED_ENTRIES } from "./lists";

const now = new Date("2026-12-20T10:00:00Z");
const fundraisers = ["fundraiser-a", "fundraiser-b"];
const admin = { id: "oc-admin", name: "Ola (OC admin)" };

function recipient(over: Partial<Recipient>): Recipient {
  return {
    id: over.name ?? "r",
    name: "Jonas Berger",
    country: "AT",
    method: "bank",
    iban: "AT611904300234573201",
    status: "active",
    verifiedAt: now.toISOString(),
    createdAt: now.toISOString(),
    updatedAt: now.toISOString(),
    ...over,
  };
}
const antarctica = recipient({ id: "r-aq", name: "Polar Station Aid", country: "AQ" });
const northKorea = recipient({ id: "r-kp", name: "Test", country: "KP" });

describe("US-30 global lists and OC policy exceptions", () => {
  it("never lets a payout through the legal list, whatever is opened", () => {
    const opened = [{ id: "EXC-0001", entryId: "legal-kp" }];
    expect(findBlocks(northKorea, FIXED_ENTRIES, countryName, opened)[0]).toMatchObject({ source: "legal" });
    expect(validateException({ entryId: "legal-kp", fundraiserId: "fundraiser-a", reason: "x", endsOn: "2027-01-31" }, fundraisers, now)).toEqual({
      ok: false,
      problems: ["entry_not_policy"],
    });
  });

  it("lets only the named fundraiser's payouts pass a policy entry, marked with the exception ID", () => {
    const opened = [{ id: "EXC-0001", entryId: "oc-aq" }];
    expect(checkRecipient(antarctica, FIXED_ENTRIES, countryName, opened)).toEqual({ blocks: [], exceptionIds: ["EXC-0001"] });
    // Without the exception (any other fundraiser) the policy entry blocks.
    expect(findBlocks(antarctica, FIXED_ENTRIES, countryName, [])[0]).toMatchObject({ source: "oc_policy" });
  });

  it("ends automatically on its date, and can be ended early", () => {
    const e: PolicyException = {
      id: "EXC-0001",
      entryId: "oc-aq",
      fundraiserId: "fundraiser-a",
      reason: "x",
      endsOn: "2026-12-21",
      grantedBy: "oc-admin",
      grantedByName: "Ola",
      grantedAt: now.toISOString(),
    };
    expect(isExceptionActive(e, new Date("2026-12-20T23:59:59Z"))).toBe(true);
    expect(isExceptionActive(e, new Date("2026-12-21T00:00:00Z"))).toBe(false);
    expect(isExceptionActive({ ...e, endedAt: now.toISOString() }, now)).toBe(false);
  });

  it("requires a policy entry, a known fundraiser, a reason and a future end date", () => {
    expect(validateException({ entryId: "oc-aq", fundraiserId: "opencharities", reason: " ", endsOn: "2026-02-30" }, fundraisers, now)).toEqual({
      ok: false,
      problems: ["fundraiser_unknown", "reason_missing", "end_date_invalid"],
    });
    expect(validateException({ entryId: "oc-aq", fundraiserId: "fundraiser-a", reason: "x", endsOn: "2026-12-20" }, fundraisers, now)).toEqual({
      ok: false,
      problems: ["end_date_past"],
    });
    for (const p of ["entry_not_policy", "fundraiser_unknown", "reason_missing", "end_date_invalid", "end_date_past"]) expect(en.Policy.problems).toHaveProperty(p);
  });

  it("lets only OC admins grant and end exceptions", async () => {
    const actions = await readFile(path.join(__dirname, "exception-actions.ts"), "utf8");
    expect(actions.match(/requireOcAdmin\(/g)).toHaveLength(2);
  });
});

describe("US-30 exceptions in storage and runs", () => {
  let dir: string;
  beforeEach(async () => {
    dir = await mkdtemp(path.join(tmpdir(), "oc-exc-"));
  });
  afterEach(async () => {
    await rm(dir, { recursive: true, force: true });
  });

  it("numbers exceptions, scopes them to the fundraiser and marks the payout", async () => {
    const store = createJsonFileStore(dir);
    const repo = createStoreExceptionRepository(store);
    const granted = await repo.grant({ entryId: "oc-aq", fundraiserId: "fundraiser-a", reason: "Trusted NGO", endsOn: "2027-01-31" }, admin, now);
    expect(granted).toMatchObject({ id: "EXC-0001", grantedByName: "Ola (OC admin)" });
    expect(await repo.activeFor("fundraiser-b", now)).toEqual([]);
    const opened = await repo.activeFor("fundraiser-a", now);

    const runs = createStorePayoutRunRepository(store, "fundraiser-a");
    const check = (r: Recipient) => checkRecipient(r, FIXED_ENTRIES, countryName, opened);
    const result = await runs.create([antarctica, northKorea], 50_000, 100_000, "staff-a", now, (r) => check(r).blocks, (r) => check(r).exceptionIds);
    if (!result.ok) throw new Error(result.refusal.reason);
    expect(result.run.payouts.map((p) => [p.state, p.exceptionIds])).toEqual([
      ["planned", ["EXC-0001"]],
      ["blocked", undefined],
    ]);

    expect(await repo.end("EXC-0001", admin, now)).toBe(true);
    expect(await repo.activeFor("fundraiser-a", now)).toEqual([]);
    expect(await repo.end("EXC-0001", admin, now)).toBe(false);
  });
});
