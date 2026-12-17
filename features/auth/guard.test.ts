import { describe, expect, it } from "vitest";
import { readSourceTree } from "@/features/test-mode/source-tree";
import { unguardedFiles } from "./guard";

describe("US-01 guard: planning pages and actions require sign-in", () => {
  it("finds no cockpit page or server action without requireStaff", () => {
    const files = ["app", "features"].flatMap((dir) => readSourceTree(dir));
    expect(
      files.some((f) => f.path === "features/payment-settings/actions.ts"),
    ).toBe(true);
    expect(unguardedFiles(files)).toEqual([]);
  });

  it("flags an unguarded page and action, but not the sign-in actions or the listed public ones (US-13)", () => {
    const files = [
      {
        path: "app/[locale]/(cockpit)/runs/page.tsx",
        content: "export default function P() {}",
      },
      {
        path: "app/[locale]/(cockpit)/pot/page.tsx",
        content: 'await requireStaff(locale, "/pot");',
      },
      {
        path: "features/payouts/actions.ts",
        content: '"use server";\nexport async function pay() {}',
      },
      {
        path: "features/confirm-receipt/actions.ts",
        content: '"use server";\nexport async function confirmByCodeAction() {}',
      },
      {
        path: "features/auth/actions.ts",
        content: '"use server";\nexport async function signInAction() {}',
      },
    ];
    expect(unguardedFiles(files)).toEqual([
      "app/[locale]/(cockpit)/runs/page.tsx",
      "features/payouts/actions.ts",
    ]);
  });
});
