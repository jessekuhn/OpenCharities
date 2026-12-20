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
  /** US-15: a donor's simulated donation; `createdBy` is "donor". */
  addDonation(amountCents: number, donorName: string, at: Date): Promise<Movement>;
  /** US-13: one negative movement per paid-out payout, with the payout's reference (PO-0001). */
  addPayouts(payouts: readonly { reference: string; amountCents: number }[], createdBy: string, at: Date): Promise<void>;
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
    async addDonation(amountCents, donorName, at) {
      if (!Number.isInteger(amountCents) || amountCents <= 0) throw new Error("A donation must be a positive amount in cents.");
      let added: Movement | undefined;
      await store.update<PotDocument>(DOCUMENT, (current) => {
        const movements = current?.movements ?? [];
        added = {
          id: randomUUID(),
          kind: "donation",
          amountCents,
          reference: nextReference(movements, "donation"),
          createdAt: at.toISOString(),
          createdBy: "donor",
          simulated: true,
          ...(donorName ? { donorName } : {}),
        };
        return { movements: [...movements, added] };
      });
      return added!;
    },
    async addPayouts(payouts, createdBy, at) {
      if (payouts.length === 0) return;
      await store.update<PotDocument>(DOCUMENT, (current) => {
        const movements = current?.movements ?? [];
        const known = new Set(movements.map((m) => m.reference));
        const added: Movement[] = payouts
          .filter((p) => !known.has(p.reference)) // never book the same payout twice
          .map((p) => ({
            id: randomUUID(),
            kind: "payout",
            amountCents: -Math.abs(p.amountCents),
            reference: p.reference,
            createdAt: at.toISOString(),
            createdBy,
            simulated: true,
          }));
        return { movements: [...movements, ...added] };
      });
    },
  };
}
