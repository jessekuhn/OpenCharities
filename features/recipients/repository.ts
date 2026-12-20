import { randomUUID } from "node:crypto";
import type { DocumentStore } from "@/lib/store";
import { maskPayoutDetails, payoutDetailsKey, type Recipient, type RecipientInput } from "./recipient";

/** One logged change to a recipient's bank or wallet details (US-03): who, when, from what to what (masked). */
export interface AccountChange {
  id: string;
  recipientId: string;
  recipientName: string;
  /** Masked old and new account, e.g. "AT61 …5678" → "0x52…8f3a". Full details are never logged. */
  from: string;
  to: string;
  /** Staff account id. */
  changedBy: string;
  changedAt: string;
}

interface RecipientsDocument {
  recipients: Recipient[];
  changes: AccountChange[];
}

export type RemoveResult = "deleted" | "archived" | "not_found";

/** Storage seam for one fundraiser's recipients. Screens and actions only see this interface. */
export interface RecipientRepository {
  /** Active recipients by default (the planning list); archived ones only when asked (reports). */
  list(options?: { includeArchived?: boolean }): Promise<Recipient[]>;
  get(id: string): Promise<Recipient | null>;
  add(inputs: readonly RecipientInput[], at: Date): Promise<Recipient[]>;
  /** Saves the edit; logs a change when the bank or wallet details differ. Returns null if not found or archived. */
  update(id: string, input: RecipientInput, changedBy: string, at: Date): Promise<Recipient | null>;
  /** US-05: marks an active recipient as verified by this staff member. Returns false if not found. */
  verify(id: string, verifiedBy: string, at: Date): Promise<boolean>;
  /** Deletes, or archives when the recipient has past payouts, so reports keep them. */
  remove(id: string, hasPastPayouts: boolean, at: Date): Promise<RemoveResult>;
  /** Logged account changes, newest first; for one recipient or all. */
  changes(recipientId?: string): Promise<AccountChange[]>;
}

const EMPTY: RecipientsDocument = { recipients: [], changes: [] };

/** One list per fundraiser (US-01): the document key carries the fundraiser. */
export function createStoreRecipientRepository(store: DocumentStore, fundraiserId: string): RecipientRepository {
  const DOCUMENT = `recipients-${fundraiserId}`;
  const read = async () => (await store.get<RecipientsDocument>(DOCUMENT)) ?? EMPTY;

  return {
    async list(options) {
      const { recipients } = await read();
      return recipients
        .filter((r) => options?.includeArchived || r.status === "active")
        .sort((a, b) => a.name.localeCompare(b.name, "en"));
    },
    async get(id) {
      return (await read()).recipients.find((r) => r.id === id) ?? null;
    },
    async add(inputs, at) {
      const now = at.toISOString();
      const added: Recipient[] = inputs.map((input) => ({ ...input, id: randomUUID(), status: "active", createdAt: now, updatedAt: now }));
      await store.update<RecipientsDocument>(DOCUMENT, (current) => {
        const doc = current ?? EMPTY;
        return { ...doc, recipients: [...doc.recipients, ...added] };
      });
      return added;
    },
    async update(id, input, changedBy, at) {
      let saved: Recipient | null = null;
      await store.update<RecipientsDocument>(DOCUMENT, (current) => {
        const doc = current ?? EMPTY;
        const before = doc.recipients.find((r) => r.id === id && r.status === "active");
        if (!before) return doc;
        const changed = payoutDetailsKey(before) !== payoutDetailsKey(input);
        const after: Recipient = {
          id,
          status: before.status,
          createdAt: before.createdAt,
          updatedAt: at.toISOString(),
          // US-05: new bank or wallet details must be verified again before anyone is paid.
          ...(!changed && before.verifiedAt ? { verifiedAt: before.verifiedAt, verifiedBy: before.verifiedBy } : {}),
          ...input,
        };
        saved = after;
        const log: AccountChange[] = changed
          ? [
              {
                id: randomUUID(),
                recipientId: id,
                recipientName: after.name,
                from: maskPayoutDetails(before),
                to: maskPayoutDetails(after),
                changedBy,
                changedAt: at.toISOString(),
              },
            ]
          : [];
        return { recipients: doc.recipients.map((r) => (r.id === id ? after : r)), changes: [...doc.changes, ...log] };
      });
      return saved;
    },
    async verify(id, verifiedBy, at) {
      let found = false;
      await store.update<RecipientsDocument>(DOCUMENT, (current) => {
        const doc = current ?? EMPTY;
        return {
          ...doc,
          recipients: doc.recipients.map((r) => {
            if (r.id !== id || r.status !== "active") return r;
            found = true;
            return { ...r, verifiedAt: at.toISOString(), verifiedBy };
          }),
        };
      });
      return found;
    },
    async remove(id, hasPastPayouts, at) {
      let result: RemoveResult = "not_found";
      await store.update<RecipientsDocument>(DOCUMENT, (current) => {
        const doc = current ?? EMPTY;
        if (!doc.recipients.some((r) => r.id === id && r.status === "active")) return doc;
        result = hasPastPayouts ? "archived" : "deleted";
        const recipients = hasPastPayouts
          ? doc.recipients.map((r) => (r.id === id ? { ...r, status: "archived" as const, updatedAt: at.toISOString() } : r))
          : doc.recipients.filter((r) => r.id !== id);
        return { ...doc, recipients };
      });
      return result;
    },
    async changes(recipientId) {
      const { changes } = await read();
      return changes.filter((c) => !recipientId || c.recipientId === recipientId).reverse();
    },
  };
}
