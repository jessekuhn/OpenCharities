/**
 * US-18 fence rules: structural checks that keep every later story inside
 * test mode. `fence.test.ts` runs them against the whole repository on every
 * `npm test` (and so in CI on every pull request).
 *
 * The rules work on plain { path, content } records, so they are pure and can
 * be tested with made-up files too. Paths use forward slashes, relative to the
 * repository root.
 */

export interface SourceFile {
  path: string;
  content: string;
}

export interface Violation {
  path: string;
  rule: "screen-outside-locale" | "document-without-test-mode-bar" | "live-setting-outside-check";
  message: string;
}

/**
 * The only files allowed to define what "live" means. Everything else must
 * import from them (`isLiveKey`, `isLiveNetwork`, `checkPaymentConfig`,
 * `lib/config` getters), so there is one rule, tested once.
 */
export const LIVE_DEFINITION_FILES: readonly string[] = [
  "lib/config/stripe-guard.ts", // OpenCharities' own guard (starter)
  "features/payment-settings/check.ts", // US-18 payment configuration check
  "features/test-mode/fence.ts", // this file names the patterns it looks for
];

/** Matches live Stripe key prefixes (sk_live_, rk_live_, pk_live_, written any way) and mainnet names. */
const LIVE_SETTING = /_live_|mainnet/i;

function isSource(path: string): boolean {
  return /\.(ts|tsx)$/.test(path) && !/\.test\.(ts|tsx)$/.test(path);
}

/** Drops block comments and line comments (but keeps "https://..." inside strings), so prose never trips a rule. */
export function stripComments(content: string): string {
  return content.replace(/\/\*[\s\S]*?\*\//g, "").replace(/(^|[^:])\/\/.*$/gm, "$1");
}

/** Rule 1: every screen (page file) lives under app/[locale], whose layout renders the test-mode bar. */
export function screensOutsideLocale(files: readonly SourceFile[]): Violation[] {
  return files
    .filter((f) => /^app\/.*\bpage\.(ts|tsx)$/.test(f.path) && !f.path.startsWith("app/[locale]/"))
    .map((f) => ({
      path: f.path,
      rule: "screen-outside-locale",
      message: "Screens must live under app/[locale]/ so the test-mode bar (US-18) is shown on them.",
    }));
}

/** Rule 2: every file that renders its own <html> document also renders <TestModeBanner>. */
export function documentsWithoutTestModeBar(files: readonly SourceFile[]): Violation[] {
  return files
    .filter((f) => f.path.startsWith("app/") && isSource(f.path) && /<html[\s>]/.test(stripComments(f.content)))
    .filter((f) => !/<TestModeBanner[\s/>]/.test(stripComments(f.content)))
    .map((f) => ({
      path: f.path,
      rule: "document-without-test-mode-bar",
      message: "This file renders an <html> document without <TestModeBanner>; every screen must show test mode (US-18).",
    }));
}

/** Rule 3: no code outside LIVE_DEFINITION_FILES writes its own live-key or mainnet logic. */
export function liveSettingsOutsideCheck(files: readonly SourceFile[]): Violation[] {
  return files
    .filter(
      (f) => isSource(f.path) && !LIVE_DEFINITION_FILES.includes(f.path) && LIVE_SETTING.test(stripComments(f.content)),
    )
    .map((f) => ({
      path: f.path,
      rule: "live-setting-outside-check",
      message:
        "Mentions a live key prefix or a mainnet. Reuse isLiveKey / isLiveNetwork / checkPaymentConfig " +
        "from features/payment-settings instead of a second rule (US-18).",
    }));
}

export function checkFence(files: readonly SourceFile[]): Violation[] {
  return [...screensOutsideLocale(files), ...documentsWithoutTestModeBar(files), ...liveSettingsOutsideCheck(files)];
}
