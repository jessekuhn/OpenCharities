import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { isOcAdmin } from "@/features/auth/accounts";
import { createStoreTeamRepository } from "@/features/auth/team";
import { createJsonFileStore } from "@/lib/store/json-file-store";
import en from "@/messages/en.json";
import { allowedActions, decide, isDecided, needsReview, SEED_CASES, type ReviewCase } from "./cases";
import { createStoreReviewRepository } from "./repository";

const at = new Date("2026-12-19T12:00:00Z");
const admin = { id: "oc-admin", name: "Ola (OC admin)" };
const seed = (id: string) => SEED_CASES.find((c) => c.fundraiserId === id)!;
const ids = { decisionId: "d1" };

describe("US-19 review rules", () => {
  it("queues only accounts the provider did not settle", () => {
    expect(SEED_CASES.filter(needsReview).map((c) => c.fundraiserId)).toEqual(["fundraiser-c", "fundraiser-d"]);
  });

  it("an activated or closed account is decided, not an open case; asking to resubmit keeps it open", () => {
    const after = (action: "activated" | "closed" | "resubmission_requested") => {
      const r = decide(seed("fundraiser-d"), { action, note: "Checked." }, admin, ids, at);
      if (!r.ok) throw new Error(r.refusal);
      return isDecided(r.case);
    };
    expect([after("activated"), after("closed"), after("resubmission_requested"), isDecided(seed("fundraiser-c")), isDecided(seed("fundraiser-a"))]).toEqual([true, true, false, false, false]);
  });

  it("never activates an account the provider rejected", () => {
    const rejected = seed("fundraiser-c");
    expect(allowedActions(rejected)).toEqual(["contacted", "resubmission_requested", "closed"]);
    expect(decide(rejected, { action: "activated", note: "" }, admin, ids, at)).toEqual({ ok: false, refusal: "provider_rejected" });
  });

  it("can activate an account held for review, stored with name and time", () => {
    const result = decide(seed("fundraiser-d"), { action: "activated", note: "Checked the bank letter." }, admin, ids, at);
    if (!result.ok) throw new Error(result.refusal);
    expect(result.case.account).toBe("active");
    expect(result.case.decisions).toEqual([
      { id: "d1", action: "activated", note: "Checked the bank letter.", by: "oc-admin", byName: "Ola (OC admin)", at: at.toISOString() },
    ]);
  });

  it("contacts, asks to resubmit and closes; a closed account takes no further decision", () => {
    let c: ReviewCase = seed("fundraiser-c");
    expect(decide(c, { action: "contacted", note: " " }, admin, ids, at)).toEqual({ ok: false, refusal: "note_missing" });
    for (const action of ["contacted", "resubmission_requested", "closed"] as const) {
      const r = decide(c, { action, note: "Message" }, admin, ids, at);
      if (!r.ok) throw new Error(r.refusal);
      c = r.case;
    }
    expect(c.account).toBe("closed");
    expect(c.decisions.map((d) => d.action)).toEqual(["contacted", "resubmission_requested", "closed"]);
    expect(allowedActions(c)).toEqual([]);
    expect(decide(c, { action: "contacted", note: "x" }, admin, ids, at)).toEqual({ ok: false, refusal: "account_closed" });
  });

  it("has a message for every status, action and refusal", () => {
    for (const s of ["approved", "review", "rejected"]) expect(en.Review.provider).toHaveProperty(s);
    for (const a of ["contacted", "resubmission_requested", "activated", "closed"]) {
      expect(en.Review.actions).toHaveProperty(a);
      expect(en.Review.done).toHaveProperty(a);
      expect(en.Review.logActions).toHaveProperty(a);
    }
    for (const r of ["provider_rejected", "already_active", "account_closed", "note_missing", "not_in_review"]) expect(en.Review.refusals).toHaveProperty(r);
    expect(en.Pot.problems).toHaveProperty("account_inactive");
    expect(en.Runs.refusals).toHaveProperty("account_inactive");
  });
});

describe("US-19 accounts and enforcement", () => {
  let dir: string;
  beforeEach(async () => {
    dir = await mkdtemp(path.join(tmpdir(), "oc-review-"));
  });
  afterEach(async () => {
    await rm(dir, { recursive: true, force: true });
  });

  it("starts C and D inactive, A and B active, and stores decisions", async () => {
    const repo = createStoreReviewRepository(createJsonFileStore(dir));
    expect(await Promise.all(["fundraiser-a", "fundraiser-b", "fundraiser-c", "fundraiser-d"].map((f) => repo.isActive(f)))).toEqual([true, true, false, false]);
    expect((await repo.decide("fundraiser-d", { action: "activated", note: "" }, admin, at)).ok).toBe(true);
    expect(await repo.isActive("fundraiser-d")).toBe(true);
    expect((await repo.get("fundraiser-d"))?.decisions).toHaveLength(1);
    expect(await repo.decide("fundraiser-c", { action: "activated", note: "" }, admin, at)).toEqual({ ok: false, refusal: "provider_rejected" });
    expect(await repo.decide("nobody", { action: "closed", note: "x" }, admin, at)).toEqual({ ok: false, refusal: "not_found" });
  });

  it("refuses pot top-ups, new runs and pay-outs for inactive accounts on the server", async () => {
    const pot = await readFile(path.join(__dirname, "../pot/actions.ts"), "utf8");
    const runs = await readFile(path.join(__dirname, "../payout-runs/actions.ts"), "utf8");
    expect(pot).toContain("isAccountActive(staff.fundraiserId)");
    expect(runs.match(/isAccountActive\(staff\.fundraiserId\)/g)).toHaveLength(2);
  });

  it("lets only OC admins decide, and sends OC admins away from fundraiser screens", async () => {
    const actions = await readFile(path.join(__dirname, "actions.ts"), "utf8");
    expect(actions).toContain("requireOcAdmin(locale, path)");
    const server = await readFile(path.join(__dirname, "../auth/server.ts"), "utf8");
    expect(server).toContain('if (isOcAdmin(staff)) return redirect({ href: "/review", locale });');
    expect([isOcAdmin({ fundraiserId: "opencharities" }), isOcAdmin({ fundraiserId: "fundraiser-a" })]).toEqual([true, false]);
  });

  it("adds new demo accounts to an existing account store", async () => {
    const store = createJsonFileStore(dir);
    await store.set("team", { members: [], log: [] });
    const team = createStoreTeamRepository(store);
    expect((await team.verify("oc-admin@example.org", "test-pass-oc"))?.fundraiserId).toBe("opencharities");
    expect((await team.verify("staff-c@example.org", "test-pass-c"))?.fundraiserId).toBe("fundraiser-c");
  });
});
