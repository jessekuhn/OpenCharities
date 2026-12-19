import { randomUUID } from "node:crypto";
import type { DocumentStore } from "@/lib/store";
import { FIXED_ENTRIES, type RestrictionEntry } from "./lists";

interface RestrictionsDocument {
  entries: RestrictionEntry[];
}

/** US-05: the fundraiser's own restriction list, plus the fixed lists that apply to everyone. */
export interface RestrictionRepository {
  /** Fixed lists first, then the own list (oldest first). */
  all(): Promise<RestrictionEntry[]>;
  own(): Promise<RestrictionEntry[]>;
  add(entry: Pick<RestrictionEntry, "kind" | "country" | "region" | "name" | "reason" | "category">, addedBy: string, at: Date): Promise<RestrictionEntry>;
  /** Removes an own-list entry; the fixed lists cannot be changed here. */
  remove(id: string): Promise<boolean>;
}

/** One own list per fundraiser (US-01). */
export function createStoreRestrictionRepository(store: DocumentStore, fundraiserId: string): RestrictionRepository {
  const DOCUMENT = `restrictions-${fundraiserId}`;
  const own = async () => (await store.get<RestrictionsDocument>(DOCUMENT))?.entries ?? [];
  return {
    async all() {
      return [...FIXED_ENTRIES, ...(await own())];
    },
    own,
    async add(entry, addedBy, at) {
      const added: RestrictionEntry = { ...entry, id: randomUUID(), list: "own", addedBy, addedAt: at.toISOString() };
      await store.update<RestrictionsDocument>(DOCUMENT, (current) => ({ entries: [...(current?.entries ?? []), added] }));
      return added;
    },
    async remove(id) {
      let removed = false;
      await store.update<RestrictionsDocument>(DOCUMENT, (current) => {
        const entries = current?.entries ?? [];
        removed = entries.some((e) => e.id === id);
        return { entries: entries.filter((e) => e.id !== id) };
      });
      return removed;
    },
  };
}
