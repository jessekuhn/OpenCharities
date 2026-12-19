import { randomBytes } from "node:crypto";
import type { DocumentStore } from "@/lib/store";

export interface RunRef {
  fundraiserId: string;
  runId: string;
}

interface ProofLinksDocument {
  byToken: Record<string, RunRef>;
  /** "<fundraiserId>/<runId>" → token, so a run keeps one link. */
  byRun: Record<string, string>;
}

/** US-14: one shareable, read-only proof link per run, across all fundraisers. */
export interface ProofLinkIndex {
  /** The run's link token; created on first use. */
  linkFor(ref: RunRef): Promise<string>;
  /** Existing token or null (no side effect). */
  existing(ref: RunRef): Promise<string | null>;
  byToken(token: string): Promise<RunRef | null>;
}

const DOCUMENT = "proof-links";
const EMPTY: ProofLinksDocument = { byToken: {}, byRun: {} };
const key = (ref: RunRef) => `${ref.fundraiserId}/${ref.runId}`;

export function createStoreProofLinkIndex(store: DocumentStore): ProofLinkIndex {
  const read = async () => (await store.get<ProofLinksDocument>(DOCUMENT)) ?? EMPTY;
  return {
    async linkFor(ref) {
      let token = "";
      await store.update<ProofLinksDocument>(DOCUMENT, (current) => {
        const doc = current ?? EMPTY;
        token = doc.byRun[key(ref)] ?? randomBytes(16).toString("base64url");
        if (doc.byRun[key(ref)]) return doc;
        return { byToken: { ...doc.byToken, [token]: ref }, byRun: { ...doc.byRun, [key(ref)]: token } };
      });
      return token;
    },
    async existing(ref) {
      return (await read()).byRun[key(ref)] ?? null;
    },
    async byToken(token) {
      const { byToken } = await read();
      return Object.hasOwn(byToken, token) ? byToken[token] : null;
    },
  };
}
