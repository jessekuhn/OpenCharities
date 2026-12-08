import { stripComments, type SourceFile } from "@/features/test-mode/fence";

/**
 * US-01 guard rules: every planning page and every server action outside
 * features/auth checks the session with `requireStaff` before doing anything.
 */
export function unguardedFiles(files: readonly SourceFile[]): string[] {
  return files
    .filter((f) => !/\.test\.(ts|tsx)$/.test(f.path))
    .filter((f) => {
      const code = stripComments(f.content);
      const isCockpitPage = /^app\/\[locale\]\/\(cockpit\)\/.*page\.tsx$/.test(
        f.path,
      );
      const isServerAction =
        /^\s*["']use server["']/m.test(code) &&
        !f.path.startsWith("features/auth/");
      return (
        (isCockpitPage || isServerAction) && !/\brequireStaff\(/.test(code)
      );
    })
    .map((f) => f.path);
}
