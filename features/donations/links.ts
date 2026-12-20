import { randomBytes } from "node:crypto";
import type { DocumentStore } from "@/lib/store";

export interface DonationRef {
  fundraiserId: string;
  reference: string;
}

interface DonationLinksDocument {
  byToken: Record<string, DonationRef>;
}

/** US-15: the donor's private link to follow their gift (no account needed). */
export interface DonationLinkIndex {
  issue(ref: DonationRef): Promise<string>;
  byToken(token: string): Promise<DonationRef | null>;
}

const DOCUMENT = "donation-links";

export function createStoreDonationLinkIndex(store: DocumentStore): DonationLinkIndex {
  return {
    async issue(ref) {
      const token = randomBytes(16).toString("base64url");
      await store.update<DonationLinksDocument>(DOCUMENT, (current) => ({ byToken: { ...(current?.byToken ?? {}), [token]: ref } }));
      return token;
    },
    async byToken(token) {
      const byToken = (await store.get<DonationLinksDocument>(DOCUMENT))?.byToken ?? {};
      return Object.hasOwn(byToken, token) ? byToken[token] : null;
    },
  };
}
