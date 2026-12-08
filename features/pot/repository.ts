import { randomUUID } from "node:crypto";
import type { DocumentStore } from "@/lib/store";
import { nextReference, type Movement } from "./ledger";

interface PotDocument {
  movements: Movement[];
}

/** Storage seam for one fundraiser's pot. Screens and actions only see this interface. */
export interface PotRepository {
  /** All movements, newest first. */
  movements(): Promise<Movement[]>;
  /** Adds a simulated top-up and returns the stored movement (with its new reference). */
  addTopUp(amountCents: number, createdBy: string, at: Date): Promise<Movement>;
}

/**
 * One pot per fundraiser (US-01): the document key carries the fundraiser, so
 * staff of fundraiser A never see or change fundraiser B's pot.
 */
export function createStorePotRepository(store: DocumentStore, fundraiserId: string): PotRepository {
  const DOCUMENT = `pot-${fundraiserId}`;
  return {
    async movements() {
      const doc = await store.get<PotDocument>(DOCUMENT);
      return [...(doc?.movements ?? [])].reverse();
    },
    async addTopUp(amountCents, createdBy, at) {
      if (!Number.isInteger(amountCents) || amountCents <= 0) throw new Error("A top-up must be a positive amount in cents.");
      let added: Movement | undefined;
      // Reference and append happen under the store's lock, so two top-ups never share a reference.
      await store.update<PotDocument>(DOCUMENT, (current) => {
        const movements = current?.movements ?? [];
        added = {
          id: randomUUID(),
          kind: "top-up",
          amountCents,
          reference: nextReference(movements, "top-up"),
          createdAt: at.toISOString(),
          createdBy,
          simulated: true,
        };
        return { movements: [...movements, added] };
      });
      return added!;
    },
  };
}
