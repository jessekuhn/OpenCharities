import { randomUUID } from "node:crypto";
import type { DocumentStore } from "@/lib/store";
import { nextReference, type DirectUse, type Movement, type Receipt } from "./ledger";

interface PotDocument {
  movements: Movement[];
}

/** Storage seam for one fundraiser's pot. Screens and actions only see this interface. */
export interface PotRepository {
  /** All movements, newest first. */
  movements(): Promise<Movement[]>;
  /** Adds a simulated top-up and returns the stored movement (with its new reference). */
  addTopUp(amountCents: number, createdBy: string, at: Date, accountId?: string): Promise<Movement>;
  /** US-15: a donor's simulated donation; `createdBy` is "donor". */
  addDonation(amountCents: number, donorName: string, at: Date, accountId?: string): Promise<Movement>;
  /** US-13: one negative movement per paid-out payout, with the payout's reference (PO-0001). */
  addPayouts(payouts: readonly { reference: string; amountCents: number; accountId?: string }[], createdBy: string, at: Date): Promise<void>;
  /**
   * US-25: money spent directly by the fundraiser. Refused (null) when it is more than
   * `availableCents(movements)` allows, checked under the store's lock.
   */
  addDirectUse(amountCents: number, use: DirectUse, createdBy: string, at: Date, availableCents: (movements: Movement[]) => number, accountId?: string): Promise<Movement | null>;
  /** Moves money between two own accounts; `check` runs under the store's lock and its problem is returned. */
  addTransfer<P extends string>(transfer: NonNullable<Movement["transfer"]>, createdBy: string, at: Date, check: (movements: Movement[]) => P | null): Promise<{ ok: true; movement: Movement } | { ok: false; problem: P }>;
  /** US-25: attaches the receipt later; null if the direct use is unknown or already has one. */
  attachReceipt(reference: string, receipt: Receipt): Promise<Movement | null>;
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
    async addTopUp(amountCents, createdBy, at, accountId) {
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
          ...(accountId ? { accountId } : {}),
        };
        return { movements: [...movements, added] };
      });
      return added!;
    },
    async addDonation(amountCents, donorName, at, accountId) {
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
          ...(accountId ? { accountId } : {}),
        };
        return { movements: [...movements, added] };
      });
      return added!;
    },
    async addDirectUse(amountCents, use, createdBy, at, availableCents, accountId) {
      if (!Number.isInteger(amountCents) || amountCents <= 0) throw new Error("A direct use must be a positive amount in cents.");
      let added: Movement | null = null;
      await store.update<PotDocument>(DOCUMENT, (current) => {
        const movements = current?.movements ?? [];
        if (amountCents > availableCents(movements)) return { movements };
        added = {
          id: randomUUID(),
          kind: "direct-use",
          amountCents: -amountCents,
          reference: nextReference(movements, "direct-use"),
          createdAt: at.toISOString(),
          createdBy,
          simulated: true,
          directUse: use,
          ...(accountId ? { accountId } : {}),
        };
        return { movements: [...movements, added] };
      });
      return added;
    },
    async addTransfer(transfer, createdBy, at, check) {
      if (!Number.isInteger(transfer.cents) || transfer.cents <= 0) throw new Error("A transfer must be a positive amount in cents.");
      let result: { ok: true; movement: Movement } | { ok: false; problem: NonNullable<ReturnType<typeof check>> } | undefined;
      await store.update<PotDocument>(DOCUMENT, (current) => {
        const movements = current?.movements ?? [];
        const problem = check(movements);
        if (problem) {
          result = { ok: false, problem };
          return { movements };
        }
        const movement: Movement = { id: randomUUID(), kind: "transfer", amountCents: 0, reference: nextReference(movements, "transfer"), createdAt: at.toISOString(), createdBy, simulated: true, transfer };
        result = { ok: true, movement };
        return { movements: [...movements, movement] };
      });
      return result!;
    },
    async attachReceipt(reference, receipt) {
      let changed: Movement | null = null;
      await store.update<PotDocument>(DOCUMENT, (current) => {
        const movements = current?.movements ?? [];
        return {
          movements: movements.map((m) => {
            if (m.kind !== "direct-use" || m.reference !== reference || !m.directUse || m.directUse.receipt) return m;
            changed = { ...m, directUse: { ...m.directUse, receipt } };
            return changed;
          }),
        };
      });
      return changed;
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
            ...(p.accountId ? { accountId: p.accountId } : {}),
          }));
        return { movements: [...movements, ...added] };
      });
    },
  };
}
