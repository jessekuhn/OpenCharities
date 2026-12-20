import { stripComments, type SourceFile } from "@/features/test-mode/fence";

/**
 * Server actions that are public by design, each with its reason. Keep this list short.
 * - US-13: recipients confirm receipt without an account; a secret link token or SMS code is their proof.
 * - US-33: an invited person accepts before they have an account; the secret invitation link is their proof.
 */
export const PUBLIC_ACTION_FILES: readonly string[] = [
  "features/confirm-receipt/actions.ts",
  "features/team/accept-actions.ts",
  // US-15: donors give without an account (simulated payment, refused for live keys and inactive accounts).
  "features/donations/actions.ts",
  // US-29: recipient organizations upload proof through their secret payout link.
  "features/confirm-receipt/upload-actions.ts",
  // US-21: anyone can register an organization or a project (no account yet; refused while a live key is set).
  "features/registration/actions.ts",
];

/**
 * US-01 guard rules: every planning page and every server action outside
 * features/auth checks the session with `requireStaff` (or, for the OC review
 * queue of US-19, `requireOcAdmin`) before doing anything.
 */
export function unguardedFiles(files: readonly SourceFile[]): string[] {
  return files
    .filter((f) => !/\.test\.(ts|tsx)$/.test(f.path))
    .filter((f) => {
      const code = stripComments(f.content);
      // US-27: route handlers in the cockpit (document downloads) are guarded like pages.
      const isCockpitPage = /^app\/\[locale\]\/\(cockpit\)\/.*(page\.tsx|route\.ts)$/.test(
        f.path,
      );
      const isServerAction =
        /^\s*["']use server["']/m.test(code) &&
        !f.path.startsWith("features/auth/") &&
        !PUBLIC_ACTION_FILES.includes(f.path);
      return (
        (isCockpitPage || isServerAction) && !/\brequire(Staff|OcAdmin)\(/.test(code)
      );
    })
    .map((f) => f.path);
}
