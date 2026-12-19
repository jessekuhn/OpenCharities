import type { DocumentStore } from "@/lib/store";
import { isExceptionActive, type PolicyException } from "./exceptions";

interface ExceptionsDocument {
  exceptions: PolicyException[];
}

/** US-30: OC policy exceptions across all fundraisers (managed by OC admins). */
export interface ExceptionRepository {
  /** Newest first. */
  all(): Promise<PolicyException[]>;
  /** The exceptions in force for this fundraiser at `now`. */
  activeFor(fundraiserId: string, now: Date): Promise<PolicyException[]>;
  grant(value: Pick<PolicyException, "entryId" | "fundraiserId" | "reason" | "endsOn">, by: { id: string; name: string }, at: Date): Promise<PolicyException>;
  /** Ends an exception before its date; false if unknown or already ended. */
  end(id: string, by: { name: string }, at: Date): Promise<boolean>;
}

const DOCUMENT = "policy-exceptions";

export function createStoreExceptionRepository(store: DocumentStore): ExceptionRepository {
  const read = async () => (await store.get<ExceptionsDocument>(DOCUMENT))?.exceptions ?? [];
  return {
    async all() {
      return [...(await read())].reverse();
    },
    async activeFor(fundraiserId, now) {
      return (await read()).filter((e) => e.fundraiserId === fundraiserId && isExceptionActive(e, now));
    },
    async grant(value, by, at) {
      let granted!: PolicyException;
      await store.update<ExceptionsDocument>(DOCUMENT, (current) => {
        const exceptions = current?.exceptions ?? [];
        granted = {
          ...value,
          id: `EXC-${String(exceptions.length + 1).padStart(4, "0")}`,
          grantedBy: by.id,
          grantedByName: by.name,
          grantedAt: at.toISOString(),
        };
        return { exceptions: [...exceptions, granted] };
      });
      return granted;
    },
    async end(id, by, at) {
      let ended = false;
      await store.update<ExceptionsDocument>(DOCUMENT, (current) => ({
        exceptions: (current?.exceptions ?? []).map((e) => {
          if (e.id !== id || e.endedAt) return e;
          ended = true;
          return { ...e, endedAt: at.toISOString(), endedByName: by.name };
        }),
      }));
      return ended;
    },
  };
}
