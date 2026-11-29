import { mkdir, readFile, rename, writeFile } from "node:fs/promises";
import path from "node:path";

/**
 * A tiny persistent document store: one JSON file per named document.
 *
 * This is the storage seam of the payout module. Features never touch files
 * directly; they define their own repository interface and implement it on top
 * of a `DocumentStore`. A Firestore (emulator) store, or OpenCharities' own
 * database, can later implement the same interface without changing features.
 *
 * Local prototype only: one server process, data under a git-ignored folder.
 */
export interface DocumentStore {
  /** Reads one document; `undefined` if it was never written. */
  get<T>(key: string): Promise<T | undefined>;
  /** Replaces one document. */
  set<T>(key: string, value: T): Promise<void>;
  /** Read-modify-write under the store's lock, so two requests cannot lose an update. */
  update<T>(key: string, change: (current: T | undefined) => T): Promise<T>;
}

const KEY_PATTERN = /^[a-z0-9][a-z0-9-]*$/;

export class InvalidDocumentKeyError extends Error {
  constructor(key: string) {
    super(`Invalid document key "${key}". Use lowercase letters, digits and dashes only.`);
    this.name = "InvalidDocumentKeyError";
  }
}

export function createJsonFileStore(directory: string): DocumentStore {
  // All writes go through one promise chain: simple and enough for one dev server.
  let queue: Promise<unknown> = Promise.resolve();
  let tempCounter = 0;

  function fileFor(key: string): string {
    if (!KEY_PATTERN.test(key)) throw new InvalidDocumentKeyError(key);
    return path.join(directory, `${key}.json`);
  }

  async function read<T>(key: string): Promise<T | undefined> {
    try {
      return JSON.parse(await readFile(fileFor(key), "utf8")) as T;
    } catch (err) {
      if ((err as NodeJS.ErrnoException).code === "ENOENT") return undefined;
      throw err;
    }
  }

  async function write<T>(key: string, value: T): Promise<void> {
    const target = fileFor(key);
    await mkdir(directory, { recursive: true });
    // Write a temp file first and rename it, so a crash never leaves half a document.
    const temp = `${target}.${process.pid}.${tempCounter++}.tmp`;
    await writeFile(temp, `${JSON.stringify(value, null, 2)}\n`, "utf8");
    await rename(temp, target);
  }

  function locked<R>(task: () => Promise<R>): Promise<R> {
    const run = queue.then(task, task);
    queue = run.catch(() => undefined);
    return run;
  }

  return {
    get: (key) => read(key),
    set: (key, value) => locked(() => write(key, value)),
    update: <T>(key: string, change: (current: T | undefined) => T) =>
      locked(async () => {
        const next = change(await read<T>(key));
        await write(key, next);
        return next;
      }),
  };
}
