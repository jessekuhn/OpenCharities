import { execSync } from "node:child_process";
import type { NextConfig } from "next";
import createNextIntlPlugin from "next-intl/plugin";

const withNextIntl = createNextIntlPlugin("./i18n/request.ts");

/** Runs a git command; empty when git or the repository is not available (e.g. a zip download). */
function git(args: string): string {
  try {
    return execSync(`git ${args}`, { stdio: ["ignore", "pipe", "ignore"] }).toString().trim();
  } catch {
    return "";
  }
}

/**
 * Version shown in the test-mode bar: the latest tag (or "dev" before the first one),
 * the user story (from the branch name, else the latest "US-xx:" commit), the commit
 * and its time. On a tagged commit "release" replaces the story. Read once when `npm run dev` / `npm run build` starts.
 */
const branch = git("rev-parse --abbrev-ref HEAD");
const story = git("describe --tags --exact-match HEAD") ? "release" : (branch.match(/US-\d{2}/)?.[0] ?? git("log -50 --format=%s").match(/\bUS-\d{2}\b/)?.[0] ?? "");

const nextConfig: NextConfig = {
  // US-27: proof documents up to 5 MB are uploaded through a server action.
  experimental: { serverActions: { bodySizeLimit: "6mb" } },
  env: {
    OC_BUILD_VERSION: git("describe --tags --abbrev=0") || "dev",
    OC_BUILD_STORY: story,
    OC_BUILD_COMMIT: git("rev-parse --short HEAD"),
    OC_BUILD_TIME: git("log -1 --format=%cI"),
  },
};

export default withNextIntl(nextConfig);
