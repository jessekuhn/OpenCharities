import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { createJsonFileStore } from "@/lib/store/json-file-store";
import { canAccessFundraiser } from "./accounts";
import { createStoreTeamRepository } from "./team";
import {
  createStoreSessionRepository,
  safeNextPath,
  SESSION_TTL_MS,
} from "./sessions";

describe("US-01 credentials", () => {
  let dir: string;
  beforeEach(async () => {
    dir = await mkdtemp(path.join(tmpdir(), "oc-credentials-"));
  });
  afterEach(async () => {
    await rm(dir, { recursive: true, force: true });
  });
  it("accepts the test account, case-insensitive email", async () => {
    const team = createStoreTeamRepository(createJsonFileStore(dir));
    expect((await team.verify(" Staff-A@example.org ", "test-pass-a"))?.fundraiserId).toBe("fundraiser-a");
  });
  it("refuses a wrong password, an unknown email and another account's password", async () => {
    const team = createStoreTeamRepository(createJsonFileStore(dir));
    expect(await team.verify("staff-a@example.org", "wrong")).toBeNull();
    expect(await team.verify("nobody@example.org", "test-pass-a")).toBeNull();
    expect(await team.verify("staff-a@example.org", "test-pass-b")).toBeNull();
  });
  it("lets staff act only on their own fundraiser", () => {
    expect(
      canAccessFundraiser({ fundraiserId: "fundraiser-a" }, "fundraiser-a"),
    ).toBe(true);
    expect(
      canAccessFundraiser({ fundraiserId: "fundraiser-a" }, "fundraiser-b"),
    ).toBe(false);
  });
});

describe("US-01 sessions", () => {
  let dir: string;
  beforeEach(async () => {
    dir = await mkdtemp(path.join(tmpdir(), "oc-sessions-"));
  });
  afterEach(async () => {
    await rm(dir, { recursive: true, force: true });
  });

  it("finds a fresh session, and stores only a hash of the token", async () => {
    const repo = createStoreSessionRepository(createJsonFileStore(dir));
    const now = new Date("2026-12-08T10:00:00Z");
    const token = await repo.create("staff-b", now);
    expect(await repo.find(token, now)).toMatchObject({
      accountId: "staff-b",
      fundraiserId: "fundraiser-b",
    });
    expect(
      await readFile(path.join(dir, "sessions.json"), "utf8"),
    ).not.toContain(token);
  });

  it("refuses an unknown, expired or signed-out token", async () => {
    const repo = createStoreSessionRepository(createJsonFileStore(dir));
    const now = new Date("2026-12-08T10:00:00Z");
    const token = await repo.create("staff-a", now);
    expect(await repo.find("made-up", now)).toBeNull();
    expect(
      await repo.find(token, new Date(now.getTime() + SESSION_TTL_MS)),
    ).toBeNull();
    await repo.remove(token);
    expect(await repo.find(token, now)).toBeNull();
  });
});

describe("US-01 return path after sign-in", () => {
  it("keeps module paths and rejects anything that could leave the app", () => {
    expect(safeNextPath("/settings/payments")).toBe("/settings/payments");
    for (const bad of [
      "//evil.example",
      "https://evil.example",
      "/sign-in",
      "/x?y=1",
      undefined,
      ["/overview"],
    ]) {
      expect(safeNextPath(bad)).toBe("/overview");
    }
  });
});
