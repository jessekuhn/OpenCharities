import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import type { SourceFile } from "./fence";

/** Reads all .ts/.tsx files below `dir` (relative to the repository root) for the structural guard tests. */
export function readSourceTree(dir: string, root = process.cwd()): SourceFile[] {
  return readdirSync(path.join(root, dir), { withFileTypes: true }).flatMap((entry) => {
    const rel = `${dir}/${entry.name}`;
    if (entry.isDirectory()) return readSourceTree(rel, root);
    if (!/\.(ts|tsx)$/.test(entry.name)) return [];
    return [{ path: rel, content: readFileSync(path.join(root, rel), "utf8") }];
  });
}
