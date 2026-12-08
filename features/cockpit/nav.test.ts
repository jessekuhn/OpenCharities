import { describe, expect, it } from "vitest";
import { isActive, NAV_SECTIONS } from "./nav";

describe("cockpit navigation", () => {
  it("marks a screen and its sub-screens as active, but not look-alike paths", () => {
    expect(isActive("/settings/payments", "/settings/payments")).toBe(true);
    expect(isActive("/runs/RUN-1", "/runs")).toBe(true);
    expect(isActive("/runsheet", "/runs")).toBe(false);
  });

  it("has unique links", () => {
    const hrefs = NAV_SECTIONS.flatMap((s) => s.items.map((i) => i.href));
    expect(new Set(hrefs).size).toBe(hrefs.length);
  });
});
