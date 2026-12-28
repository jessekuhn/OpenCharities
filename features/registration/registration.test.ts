import { mkdtemp, readFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { beforeEach, describe, expect, it } from "vitest";
import { createStoreTeamRepository } from "@/features/auth/team";
import { allowedActions, decide, needsReview } from "@/features/review/cases";
import { createStoreReviewRepository } from "@/features/review/repository";
import en from "@/messages/en.json";
import { createJsonFileStore } from "@/lib/store/json-file-store";
import { register } from "./register";

const now = new Date("2026-12-20T10:00:00Z");
const oc = { id: "oc-admin", name: "Ola (OC admin)" };
let dir: string;
let deps: { store: ReturnType<typeof createJsonFileStore>; team: ReturnType<typeof createStoreTeamRepository>; reviews: ReturnType<typeof createStoreReviewRepository> };
const input = (over: Partial<Parameters<typeof register>[0]> = {}) => ({ kind: "organization", workspace: "  Kampala   Relief ", name: "Rae", email: "Rae@Example.org", password: "long-enough-1", passwordAgain: "long-enough-1", ...over });

beforeEach(async () => {
  dir = await mkdtemp(path.join(tmpdir(), "oc-reg-"));
  const store = createJsonFileStore(dir);
  deps = { store, team: createStoreTeamRepository(store), reviews: createStoreReviewRepository(store) };
});

describe("US-21 self-registration", () => {
  it("creates the workspace, an active administrator who can sign in, and a case waiting for the provider", async () => {
    const r = await register(input(), deps, now);
    if (!r.ok) throw new Error(r.problem);
    const member = await deps.team.verify("rae@example.org", "long-enough-1");
    expect(member).toMatchObject({ id: r.memberId, fundraiserId: r.fundraiserId, role: "administrator", status: "active" });
    const doc = JSON.parse(await readFile(path.join(dir, "registrations.json"), "utf8"));
    expect(doc.fundraisers[r.fundraiserId]).toMatchObject({ name: "Kampala Relief", kind: "organization" });
    const c = await deps.reviews.get(r.fundraiserId);
    expect(c).toMatchObject({ kind: "organization", account: "inactive", provider: { status: "pending" } });
    // Waiting for the provider: inactive, but not in OC's queue yet.
    expect(needsReview(c!)).toBe(false);
    expect(await deps.reviews.isActive(r.fundraiserId)).toBe(false);
  });

  it("activates the account automatically when the provider approves; an organization is published at once", async () => {
    const r = await register(input(), deps, now);
    if (!r.ok) throw new Error(r.problem);
    const c = await deps.reviews.verify(r.fundraiserId, "approved", now);
    expect(c).toMatchObject({ account: "active", provider: { status: "approved" } });
    expect(await deps.reviews.isActive(r.fundraiserId)).toBe(true);
    expect(await deps.reviews.isPublished(r.fundraiserId)).toBe(true);
    expect(needsReview(c!)).toBe(false);
    // The provider answers once; a second status update changes nothing.
    expect(await deps.reviews.verify(r.fundraiserId, "rejected", now)).toBeNull();
  });

  it.each(["review", "rejected"] as const)("keeps the account inactive and sends it to OC's queue when the provider says %s", async (status) => {
    const r = await register(input(), deps, now);
    if (!r.ok) throw new Error(r.problem);
    const c = await deps.reviews.verify(r.fundraiserId, status, now);
    expect(c?.account).toBe("inactive");
    expect(c?.provider.reason).not.toBe("");
    expect(needsReview(c!)).toBe(true);
    expect(allowedActions(c!).includes("activated")).toBe(status === "review");
  });

  it("a rejected account can be resubmitted and then approved; OC's decisions stay on record", async () => {
    const r = await register(input(), deps, now);
    if (!r.ok) throw new Error(r.problem);
    expect(await deps.reviews.resubmit(r.fundraiserId, now)).toBeNull(); // still pending
    await deps.reviews.verify(r.fundraiserId, "rejected", now);
    await deps.reviews.decide(r.fundraiserId, { action: "resubmission_requested", note: "" }, oc, now);
    const again = (await deps.reviews.resubmit(r.fundraiserId, now))!;
    expect(again).toMatchObject({ account: "inactive", provider: { status: "pending", reason: "" } });
    expect([again.decisions.length, needsReview(again)]).toEqual([1, false]);
    expect((await deps.reviews.verify(r.fundraiserId, "approved", now))?.account).toBe("active");
    expect(await deps.reviews.resubmit(r.fundraiserId, now)).toBeNull();
  });

  it("a held account can be resubmitted only after OC asked for it; a closed one never", async () => {
    const r = await register(input(), deps, now);
    if (!r.ok) throw new Error(r.problem);
    await deps.reviews.verify(r.fundraiserId, "review", now);
    expect(await deps.reviews.resubmit(r.fundraiserId, now)).toBeNull();
    await deps.reviews.decide(r.fundraiserId, { action: "resubmission_requested", note: "" }, oc, now);
    expect((await deps.reviews.resubmit(r.fundraiserId, now))?.provider.status).toBe("pending");
    await deps.reviews.verify(r.fundraiserId, "rejected", now);
    await deps.reviews.decide(r.fundraiserId, { action: "closed", note: "Fraud" }, oc, now);
    expect(await deps.reviews.resubmit(r.fundraiserId, now)).toBeNull();
  });

  it("an individual's project is active after approval but published only once OC approves it", async () => {
    const r = await register(input({ kind: "individual", email: "ivy@example.org" }), deps, now);
    if (!r.ok) throw new Error(r.problem);
    const c = (await deps.reviews.verify(r.fundraiserId, "approved", now))!;
    expect([c.account, await deps.reviews.isPublished(r.fundraiserId)]).toEqual(["active", false]);
    expect(needsReview(c)).toBe(true);
    expect(allowedActions(c)).toEqual(["contacted", "resubmission_requested", "published", "closed"]);
    const done = await deps.reviews.decide(r.fundraiserId, { action: "published", note: "" }, oc, now);
    expect(done.ok && done.case.published).toBe(true);
    expect(await deps.reviews.isPublished(r.fundraiserId)).toBe(true);
    expect(needsReview((await deps.reviews.get(r.fundraiserId))!)).toBe(false);
  });

  it("does not publish an individual's project while the account is inactive", async () => {
    const r = await register(input({ kind: "individual", email: "ivy@example.org" }), deps, now);
    if (!r.ok) throw new Error(r.problem);
    const c = (await deps.reviews.verify(r.fundraiserId, "review", now))!;
    expect(allowedActions(c)).not.toContain("published");
    expect(decide(c, { action: "published", note: "" }, oc, { decisionId: "d1" }, now)).toEqual({ ok: false, refusal: "not_publishable" });
    // OC activates the held account first, then publishes.
    const activated = decide(c, { action: "activated", note: "" }, oc, { decisionId: "d2" }, now);
    expect(activated.ok && allowedActions(activated.case)).toContain("published");
  });

  it("refuses incomplete registrations and a taken email, and keeps nothing", async () => {
    const problems = [];
    for (const over of [{ kind: "club" }, { workspace: "  " }, { workspace: "x".repeat(81) }, { name: " " }, { email: "rae" }, { password: "short", passwordAgain: "short" }, { passwordAgain: "different-1" }, { email: "staff-a@example.org" }]) {
      const r = await register(input(over), deps, now);
      problems.push(r.ok ? "ok" : r.problem);
    }
    expect(problems).toEqual(["kind_invalid", "workspace_missing", "workspace_too_long", "name_missing", "email_invalid", "password_too_short", "passwords_differ", "email_taken"]);
    expect(await deps.store.get("registrations")).toBeUndefined();
    for (const p of problems) expect(en.Register.problems).toHaveProperty(p);
  });

  it("leaves the demo accounts as they were", async () => {
    const c = await deps.reviews.get("fundraiser-a");
    expect([c?.kind, await deps.reviews.isPublished("fundraiser-a"), await deps.reviews.isActive("fundraiser-a")]).toEqual([undefined, true, true]);
    expect(Object.keys(en.Review.provider)).toEqual(["pending", "approved", "review", "rejected"]);
  });
});
