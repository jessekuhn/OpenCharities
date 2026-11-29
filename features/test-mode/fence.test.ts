import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import {
  checkFence,
  documentsWithoutTestModeBar,
  liveSettingsOutsideCheck,
  screensOutsideLocale,
  stripComments,
  type SourceFile,
} from "./fence";

const ROOT = process.cwd();
const SCANNED = ["app", "features", "lib", "components"];

function readTree(dir: string): SourceFile[] {
  return readdirSync(path.join(ROOT, dir), { withFileTypes: true }).flatMap((entry) => {
    const rel = `${dir}/${entry.name}`;
    if (entry.isDirectory()) return readTree(rel);
    if (!/\.(ts|tsx)$/.test(entry.name)) return [];
    return [{ path: rel, content: readFileSync(path.join(ROOT, rel), "utf8") }];
  });
}

describe("US-18 fence: the whole repository", () => {
  const files = SCANNED.flatMap(readTree);

  it("scans the real source tree", () => {
    expect(files.some((f) => f.path === "app/[locale]/layout.tsx")).toBe(true);
    expect(files.length).toBeGreaterThan(30);
  });

  it("keeps every screen, document and live-setting rule inside the test-mode fence", () => {
    // If this fails, the message says which file breaks which rule and what to do instead.
    expect(checkFence(files)).toEqual([]);
  });
});

describe("US-18 fence rules catch violations", () => {
  it("flags a screen outside app/[locale]", () => {
    const files = [
      { path: "app/[locale]/(cockpit)/runs/page.tsx", content: "" },
      { path: "app/admin/page.tsx", content: "" },
      { path: "app/api/payouts/route.ts", content: "" },
    ];
    expect(screensOutsideLocale(files).map((v) => v.path)).toEqual(["app/admin/page.tsx"]);
  });

  it("flags an <html> document without the test-mode bar", () => {
    const files = [
      { path: "app/not-found.tsx", content: "<html><body><TestModeBanner locale={l} /></body></html>" },
      { path: "app/global-not-found.tsx", content: '<html lang="en"><body>404</body></html>' },
    ];
    expect(documentsWithoutTestModeBar(files).map((v) => v.path)).toEqual(["app/global-not-found.tsx"]);
  });

  it("ignores comments, so explaining a rule never breaks it", () => {
    const files = [
      { path: "app/layout.tsx", content: "// The <html> element lives in app/[locale]/layout.tsx\nexport default f;" },
      { path: "features/x/y.ts", content: '/* never accept sk_live_ or mainnet */ const url = "https://a.b"; // mainnet' },
    ];
    expect(checkFence(files)).toEqual([]);
    expect(stripComments('const u = "https://x.y/z"; // note')).toBe('const u = "https://x.y/z"; ');
  });

  it("flags live-key or mainnet logic outside the shared check, but not in tests", () => {
    const files = [
      { path: "features/provider-connect/connect.ts", content: 'if (key.startsWith("sk_live_")) refuse();' },
      { path: "features/wallets/networks.ts", content: 'const NETWORKS = ["base-sepolia", "Base-Mainnet"];' },
      { path: "features/wallets/networks.test.ts", content: 'expect(isLiveNetwork("base-mainnet")).toBe(true);' },
      { path: "features/payment-settings/check.ts", content: "const LIVE = /(sk|rk|pk)_live_/i;" },
    ];
    expect(liveSettingsOutsideCheck(files).map((v) => v.path)).toEqual([
      "features/provider-connect/connect.ts",
      "features/wallets/networks.ts",
    ]);
  });
});
