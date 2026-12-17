import { randomBytes, randomInt } from "node:crypto";
import type { DocumentStore } from "@/lib/store";
import { CODE_ALPHABET, CODE_LENGTH, type ConfirmationSecret } from "./run";

/** Where a confirmation link or code points. */
export interface PayoutRef {
  fundraiserId: string;
  runId: string;
  payoutId: string;
}

interface ConfirmationsDocument {
  byToken: Record<string, PayoutRef>;
  byCode: Record<string, PayoutRef>;
}

/**
 * US-13: one index across all fundraisers, so a recipient's link or code finds
 * their payout without signing in. Codes are unique across the index.
 */
export interface ConfirmationIndex {
  /** New link token and code for each payout; stored before they are handed out. */
  issue(refs: readonly PayoutRef[]): Promise<Map<string, ConfirmationSecret>>;
  byToken(token: string): Promise<PayoutRef | null>;
  byCode(code: string): Promise<PayoutRef | null>;
}

const DOCUMENT = "confirmations";

function newCode(): string {
  let code = "";
  for (let i = 0; i < CODE_LENGTH; i++) code += CODE_ALPHABET[randomInt(CODE_ALPHABET.length)];
  return code;
}

export function createStoreConfirmationIndex(store: DocumentStore): ConfirmationIndex {
  const read = async () => (await store.get<ConfirmationsDocument>(DOCUMENT)) ?? { byToken: {}, byCode: {} };
  return {
    async issue(refs) {
      const secrets = new Map<string, ConfirmationSecret>();
      await store.update<ConfirmationsDocument>(DOCUMENT, (current) => {
        const byToken = { ...(current?.byToken ?? {}) };
        const byCode = { ...(current?.byCode ?? {}) };
        for (const ref of refs) {
          const token = randomBytes(16).toString("base64url"); // 128 bits: cannot be guessed
          let code = newCode();
          while (byCode[code]) code = newCode();
          byToken[token] = ref;
          byCode[code] = ref;
          secrets.set(ref.payoutId, { token, code });
        }
        return { byToken, byCode };
      });
      return secrets;
    },
    async byToken(token) {
      const { byToken } = await read();
      return Object.hasOwn(byToken, token) ? byToken[token] : null;
    },
    async byCode(code) {
      const { byCode } = await read();
      return Object.hasOwn(byCode, code) ? byCode[code] : null;
    },
  };
}
