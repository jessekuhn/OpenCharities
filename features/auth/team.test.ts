import { mkdtemp, readFile, rm } from "node:fs/promises";
import { readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { createJsonFileStore } from "@/lib/store/json-file-store";
import { can } from "./roles";
import { createStoreSessionRepository } from "./sessions";
import { createStoreTeamRepository, INVITE_TTL_MS, type Member } from "./team";

describe("US-33 roles", () => {
  it("administrators do everything, approvers plan and pay out, planners only plan", () => {
    expect(["plan", "pay_out", "manage_payment_settings", "manage_team"].map((p) => can("administrator", p as never))).toEqual([true, true, true, true]);
    expect(["plan", "pay_out", "manage_payment_settings", "manage_team"].map((p) => can("approver", p as never))).toEqual([true, true, false, false]);
    expect(["plan", "pay_out", "manage_payment_settings", "manage_team"].map((p) => can("planner", p as never))).toEqual([true, false, false, false]);
  });

  it("the server checks the permission in the actions that need it", () => {
    const source = (file: string) => readFileSync(path.join(process.cwd(), file), "utf8");
    expect(source("features/payout-runs/actions.ts")).toMatch(/requireStaff\(locale, `\/runs\/\$\{runId\}`, "pay_out"\)/);
    expect(source("features/team/actions.ts")).toContain('requireStaff(locale, "/team", "manage_team")');
    expect(source("features/payment-settings/actions.ts")).toContain('"manage_payment_settings"');
  });
});

describe("US-33 team: invite, roles, remove", () => {
  let dir: string;
  const t0 = new Date("2026-12-17T09:00:00Z");
  const later = (minutes: number) => new Date(t0.getTime() + minutes * 60_000);
  beforeEach(async () => {
    dir = await mkdtemp(path.join(tmpdir(), "oc-team-"));
  });
  afterEach(async () => {
    await rm(dir, { recursive: true, force: true });
  });

  async function setUp() {
    const store = createJsonFileStore(dir);
    const team = createStoreTeamRepository(store, () => t0);
    const sessions = createStoreSessionRepository(store, team);
    const alex = (await team.get("staff-a"))!;
    return { store, team, sessions, alex };
  }

  async function invitedAndAccepted(team: Awaited<ReturnType<typeof setUp>>["team"], by: Member, role: "planner" | "approver" | "administrator") {
    const invite = await team.invite(by, { name: "Pat Planner", email: "Pat@Example.org", role }, t0);
    if (!invite.ok) throw new Error(invite.refusal);
    const accepted = await team.accept(invite.token, "a-long-password", "a-long-password", later(5));
    if (!accepted.ok) throw new Error(accepted.refusal);
    return accepted.member;
  }

  it("given an invited user, when they accept, they get only the role the administrator assigned", async () => {
    const { team, sessions, alex } = await setUp();
    expect(alex).toMatchObject({ role: "administrator", status: "active", fundraiserId: "fundraiser-a" });

    const invite = await team.invite(alex, { name: "Pat Planner", email: "pat@example.org", role: "planner" }, t0);
    if (!invite.ok) throw new Error("expected an invitation");
    expect(invite.member.status).toBe("invited");
    expect(await team.verify("pat@example.org", "anything-at-all")).toBeNull(); // no access before accepting

    const accepted = await team.accept(invite.token, "a-long-password", "a-long-password", later(5));
    expect(accepted).toMatchObject({ ok: true, member: { role: "planner", status: "active", fundraiserId: "fundraiser-a" } });
    const pat = await team.verify("PAT@example.org", "a-long-password");
    const token = await sessions.create(pat!.id, later(6));
    expect(await sessions.find(token, later(6))).toMatchObject({ role: "planner", fundraiserId: "fundraiser-a" });

    // The link works once.
    expect(await team.accept(invite.token, "another-password", "another-password", later(7))).toEqual({ ok: false, refusal: "invite_invalid" });
  });

  it("when the administrator removes them, they lose access at their next request", async () => {
    const { team, sessions, alex } = await setUp();
    const pat = await invitedAndAccepted(team, alex, "approver");
    const token = await sessions.create(pat.id, later(10));
    expect(await sessions.find(token, later(11))).not.toBeNull();

    expect(await team.remove(alex, pat.id, later(12))).toEqual({ ok: true });
    expect(await sessions.find(token, later(13))).toBeNull(); // the same, still unexpired session
    expect(await team.verify("pat@example.org", "a-long-password")).toBeNull();
    expect((await team.members("fundraiser-a")).map((m) => m.name)).toEqual(["Alex (staff, A)"]);
  });

  it("a role change applies at the next request", async () => {
    const { team, sessions, alex } = await setUp();
    const pat = await invitedAndAccepted(team, alex, "planner");
    const token = await sessions.create(pat.id, later(10));
    await team.changeRole(alex, pat.id, "approver", later(11));
    expect((await sessions.find(token, later(12)))?.role).toBe("approver");
  });

  it("logs every change with name and time", async () => {
    const { team, alex } = await setUp();
    const pat = await invitedAndAccepted(team, alex, "planner");
    await team.changeRole(alex, pat.id, "approver", later(20));
    await team.remove(alex, pat.id, later(30));
    expect((await team.log("fundraiser-a")).map((c) => [c.at, c.byName, c.action, c.memberName, c.from ?? "", c.to ?? ""])).toEqual([
      ["2026-12-17T09:30:00.000Z", "Alex (staff, A)", "removed", "Pat Planner", "", ""],
      ["2026-12-17T09:20:00.000Z", "Alex (staff, A)", "role_changed", "Pat Planner", "planner", "approver"],
      ["2026-12-17T09:05:00.000Z", "Pat Planner", "accepted", "Pat Planner", "", "planner"],
      ["2026-12-17T09:00:00.000Z", "Alex (staff, A)", "invited", "Pat Planner", "", "planner"],
    ]);
    expect(await team.log("fundraiser-b")).toEqual([]);
  });

  it("the last administrator cannot be removed or demoted; with a second administrator they can", async () => {
    const { team, alex } = await setUp();
    expect(await team.remove(alex, alex.id, t0)).toEqual({ ok: false, refusal: "last_administrator" });
    expect(await team.changeRole(alex, alex.id, "planner", t0)).toEqual({ ok: false, refusal: "last_administrator" });

    // A pending administrator invitation does not count: only active administrators do.
    const pending = await team.invite(alex, { name: "Kim", email: "kim@example.org", role: "administrator" }, t0);
    expect(pending.ok).toBe(true);
    expect(await team.remove(alex, alex.id, t0)).toEqual({ ok: false, refusal: "last_administrator" });

    const sam = await invitedAndAccepted(team, alex, "administrator");
    expect(await team.changeRole(sam, alex.id, "planner", later(10))).toEqual({ ok: true });
    expect(await team.remove(sam, alex.id, later(11))).toEqual({ ok: true });
    expect(await team.remove(sam, sam.id, later(12))).toEqual({ ok: false, refusal: "last_administrator" });
  });

  it("refuses bad invitations, expired and replaced links, and another fundraiser's administrator", async () => {
    const { team, alex } = await setUp();
    const bo = (await team.get("staff-b"))!;
    expect(await team.invite(alex, { name: "", email: "x@example.org", role: "planner" }, t0)).toEqual({ ok: false, refusal: "name_missing" });
    expect(await team.invite(alex, { name: "X", email: "not-an-email", role: "planner" }, t0)).toEqual({ ok: false, refusal: "email_invalid" });
    expect(await team.invite(alex, { name: "X", email: "STAFF-B@example.org", role: "planner" }, t0)).toEqual({ ok: false, refusal: "email_taken" });

    const first = await team.invite(alex, { name: "Lee", email: "lee@example.org", role: "planner" }, t0);
    if (!first.ok) throw new Error("expected an invitation");
    expect(await team.findInvite(first.token, new Date(t0.getTime() + INVITE_TTL_MS))).toBeNull(); // expired after 7 days
    const renewed = await team.renewInvite(alex, first.member.id, later(1));
    if (!renewed.ok) throw new Error("expected a new link");
    expect(await team.findInvite(first.token, later(2))).toBeNull(); // old link no longer works
    expect((await team.findInvite(renewed.token, later(2)))?.name).toBe("Lee");
    expect(await team.accept(renewed.token, "short", "short", later(3))).toEqual({ ok: false, refusal: "password_too_short" });
    expect(await team.accept(renewed.token, "a-long-password", "a-long-passwort", later(3))).toEqual({ ok: false, refusal: "passwords_differ" });

    // US-01: B's administrator cannot touch A's team.
    expect(await team.changeRole(bo, first.member.id, "administrator", t0)).toEqual({ ok: false, refusal: "not_found" });
    expect(await team.remove(bo, alex.id, t0)).toEqual({ ok: false, refusal: "not_found" });
  });

  it("stores passwords and invitation links only as hashes", async () => {
    const { team, alex } = await setUp();
    const invite = await team.invite(alex, { name: "Pat", email: "pat@example.org", role: "planner" }, t0);
    if (!invite.ok) throw new Error("expected an invitation");
    await team.accept(invite.token, "a-long-password", "a-long-password", later(1));
    const onDisk = await readFile(path.join(dir, "team.json"), "utf8");
    for (const secret of ["test-pass-a", "test-pass-b", "a-long-password", invite.token]) expect(onDisk).not.toContain(secret);
  });
});
