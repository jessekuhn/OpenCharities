/* global console, process */
// Resets all local test data; the old data is kept as a backup.
//   npm run demo:reset    prepared for the demo (docs/demo-script.md)
//   npm run data:clear    empty, as on the first start (for the manual test guide)
import path from "node:path";
import { fileURLToPath } from "node:url";
import { createViteServer } from "vitest/node";

const mode = process.argv.includes("--empty") ? "empty" : "demo";
process.chdir(path.join(path.dirname(fileURLToPath(import.meta.url)), ".."));

// The app's own TypeScript modules, loaded through the Vite that ships with Vitest.
const vite = await createViteServer({ configFile: "vitest.config.ts", logLevel: "error", appType: "custom", server: { middlewareMode: true, ws: false, watch: null } });
try {
  const { getAppUrl, getDataDir } = await vite.ssrLoadModule("/lib/config/index.ts");
  const { resetDataFolder } = await vite.ssrLoadModule("/features/demo-data/index.ts");
  const { backup, donationToken } = await resetDataFolder(getDataDir(), mode, new Date());
  console.info(mode === "demo" ? "Demo data is ready." : "All test data is cleared.");
  console.info(backup ? `Your old data is kept in ${backup}` : "There was no old data to keep.");
  if (donationToken) console.info(`Donor view of the first gift: ${getAppUrl()}/en/donation/${donationToken}`);
  console.info("Everyone is signed out: reload the page and sign in again.");
} catch (err) {
  const locked = ["EPERM", "EBUSY", "EACCES"].includes(err?.code);
  console.error(locked ? "The data folder is in use. Stop the app (Ctrl+C) and close open files from it, then try again. Nothing was changed." : err);
  process.exitCode = 1;
} finally {
  await vite.close();
}
