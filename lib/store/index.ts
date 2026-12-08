import path from "node:path";
import { getDataDir } from "@/lib/config";
import { createJsonFileStore, type DocumentStore } from "./json-file-store";

export type { DocumentStore } from "./json-file-store";
export { createJsonFileStore, InvalidDocumentKeyError } from "./json-file-store";

// One store per server process. Kept on globalThis so dev hot reloads do not
// create a second store with its own write queue.
const globalForStore = globalThis as unknown as { __ocDocumentStore?: DocumentStore };

/** The app's document store (server-side only). */
export function getStore(): DocumentStore {
  globalForStore.__ocDocumentStore ??= createJsonFileStore(
    // Runtime data, not code: tell Turbopack not to trace this path into the server bundle.
    path.resolve(/*turbopackIgnore: true*/ process.cwd(), getDataDir()),
  );
  return globalForStore.__ocDocumentStore;
}
