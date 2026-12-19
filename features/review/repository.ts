import { randomUUID } from "node:crypto";
import type { DocumentStore } from "@/lib/store";
import { decide, SEED_CASES, type DecisionAction, type DecisionRefusal, type ReviewCase } from "./cases";

interface ReviewDocument {
  cases: Record<string, ReviewCase>;
}

/** US-19: fundraiser account reviews, across all fundraisers (OC side). */
export interface ReviewRepository {
  all(): Promise<ReviewCase[]>;
  get(fundraiserId: string): Promise<ReviewCase | null>;
  /** True unless the account is inactive or closed. A fundraiser without a case is active. */
  isActive(fundraiserId: string): Promise<boolean>;
  decide(
    fundraiserId: string,
    input: { action: DecisionAction; note: string },
    by: { id: string; name: string },
    at: Date,
  ): Promise<{ ok: true; case: ReviewCase } | { ok: false; refusal: DecisionRefusal | "not_found" }>;
}

const DOCUMENT = "account-reviews";

/** Demo cases missing from the store are added (so older data gets C and D too). */
function withSeeds(doc: ReviewDocument | null): ReviewDocument {
  const cases = { ...(doc?.cases ?? {}) };
  for (const c of SEED_CASES) if (!cases[c.fundraiserId]) cases[c.fundraiserId] = c;
  return { cases };
}

export function createStoreReviewRepository(store: DocumentStore): ReviewRepository {
  const read = async () => withSeeds((await store.get<ReviewDocument>(DOCUMENT)) ?? null);
  return {
    async all() {
      return Object.values((await read()).cases);
    },
    async get(fundraiserId) {
      const { cases } = await read();
      return Object.hasOwn(cases, fundraiserId) ? cases[fundraiserId] : null;
    },
    async isActive(fundraiserId) {
      const { cases } = await read();
      return !Object.hasOwn(cases, fundraiserId) || cases[fundraiserId].account === "active";
    },
    async decide(fundraiserId, input, by, at) {
      let outcome: { ok: true; case: ReviewCase } | { ok: false; refusal: DecisionRefusal | "not_found" } = { ok: false, refusal: "not_found" };
      await store.update<ReviewDocument>(DOCUMENT, (current) => {
        const doc = withSeeds(current ?? null);
        if (!Object.hasOwn(doc.cases, fundraiserId)) return doc;
        outcome = decide(doc.cases[fundraiserId], input, by, { decisionId: randomUUID() }, at);
        return outcome.ok ? { cases: { ...doc.cases, [fundraiserId]: outcome.case } } : doc;
      });
      return outcome;
    },
  };
}
