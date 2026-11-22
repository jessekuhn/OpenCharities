import { getMemoryRunStore } from "./memory-store";
import type { RunStore } from "./store";

/** The store this server uses. Swap in a Firestore-emulator store here once Java is available. */
export function getRunStore(): RunStore {
  return getMemoryRunStore();
}
