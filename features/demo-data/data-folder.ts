import { mkdir, mkdtemp, readdir, rename, rm, stat } from "node:fs/promises";
import path from "node:path";
import { createJsonFileStore } from "@/lib/store/json-file-store";
import { seedDemoData } from "./demo-data";

const exists = async (dir: string) => (await stat(dir).catch(() => null))?.isDirectory() ?? false;

/**
 * Replaces the data folder with a clean one, prepared for the demo or empty. The old
 * folder is moved to `<data folder>-backups/<time>`, never deleted. The new data is
 * complete before anything is moved, so a failure leaves the old data in place.
 */
export async function resetDataFolder(dataDir: string, mode: "demo" | "empty", now: Date): Promise<{ backup: string | null; donationToken: string | null }> {
  const target = path.resolve(dataDir);
  const backups = `${target}-backups`;
  await mkdir(backups, { recursive: true });
  const fresh = await mkdtemp(path.join(backups, "new-"));
  try {
    const donationToken = mode === "demo" ? (await seedDemoData(createJsonFileStore(fresh), now)).donationToken : null;
    let backup: string | null = null;
    if ((await exists(target)) && (await readdir(target)).length > 0) {
      backup = path.join(backups, now.toISOString().slice(0, 19).replace(/[:T]/g, "-"));
      if (await exists(backup)) throw new Error(`The backup ${backup} already exists. Wait a second and try again.`);
      await rename(target, backup);
    } else {
      await rm(target, { recursive: true, force: true }); // empty or missing
    }
    try {
      await rename(fresh, target);
    } catch (err) {
      if (backup) await rename(backup, target);
      throw err;
    }
    return { backup, donationToken };
  } catch (err) {
    await rm(fresh, { recursive: true, force: true });
    throw err;
  }
}
