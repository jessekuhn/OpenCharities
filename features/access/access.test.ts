import { describe, expect, it } from "vitest";
import { hasRole } from "./accounts";
import { createDemoIdentityProvider } from "./identity";
import { createSessionToken, readSessionToken, safeNextPath } from "./session";

const NOW = new Date("2026-11-22T10:00:00Z");

describe("session tokens", () => {
  it("round-trips the email and refuses tampering, other secrets and expiry", () => {
    const token = createSessionToken("finance@group05.example.org", "secret-a", NOW, 60);
    expect(readSessionToken(token, "secret-a", NOW)).toBe("finance@group05.example.org");
    expect(readSessionToken(token, "secret-b", NOW)).toBeNull();
    expect(readSessionToken(`${token}x`, "secret-a", NOW)).toBeNull();
    expect(readSessionToken(token, "secret-a", new Date(NOW.getTime() + 61_000))).toBeNull();
    expect(readSessionToken(undefined, "secret-a", NOW)).toBeNull();
    expect(readSessionToken("garbage", "secret-a", NOW)).toBeNull();
  });

  it("only allows same-site paths after login", () => {
    expect(safeNextPath("/planner", "/")).toBe("/planner");
    expect(safeNextPath("//evil.example", "/")).toBe("/");
    expect(safeNextPath("https://evil.example", "/")).toBe("/");
    expect(safeNextPath(undefined, "/planner")).toBe("/planner");
  });
});

describe("demo identity provider", () => {
  const accounts = [
    { email: "p@example.org", password: "pw", displayName: "P", roles: ["planner" as const], recipientId: null },
    { email: "r@example.org", password: "pw", displayName: "R", roles: ["recipient" as const], recipientId: "REC-001" },
  ];

  it("accepts the right password only and never returns it", async () => {
    const idp = createDemoIdentityProvider(accounts);
    const user = await idp.verifyPassword(" P@example.org ", "pw");
    expect(user).toEqual({ email: "p@example.org", displayName: "P", roles: ["planner"], recipientId: null });
    expect(await idp.verifyPassword("p@example.org", "wrong")).toBeNull();
    expect(await idp.verifyPassword("nobody@example.org", "pw")).toBeNull();
    expect(hasRole(user, "planner")).toBe(true);
    expect(hasRole(user, "recipient")).toBe(false);
    expect(hasRole(null, "planner")).toBe(false);
    expect((await idp.findUser("r@example.org"))?.recipientId).toBe("REC-001");
  });
});
