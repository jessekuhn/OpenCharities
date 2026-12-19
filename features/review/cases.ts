/**
 * US-19: the OC review queue. The payment provider checks every fundraiser
 * account (simulated here); OC steps in only where that check did not settle the
 * case: the provider rejected the account or holds it for review.
 * Pure rules, so the screens, the actions and the tests use the same ones.
 */
export type ProviderStatus = "approved" | "review" | "rejected";
export type AccountStatus = "active" | "inactive" | "closed";
export type DecisionAction = "contacted" | "resubmission_requested" | "activated" | "closed";

export interface Decision {
  id: string;
  action: DecisionAction;
  /** Message to the fundraiser (contact) or the reason for the decision. */
  note: string;
  /** OC admin account id and name at the time. */
  by: string;
  byName: string;
  at: string;
}

export interface ReviewCase {
  fundraiserId: string;
  provider: {
    status: ProviderStatus;
    /** The provider's own reason, shown to the OC admin as given. */
    reason: string;
    /** Provider's case reference (simulated). */
    reference: string;
    at: string;
  };
  /** Only active accounts can fund a pot, create or pay out a run. */
  account: AccountStatus;
  decisions: Decision[];
}

/** The demo cases (simulated provider results). A and B passed the provider's check. */
export const SEED_CASES: readonly ReviewCase[] = [
  {
    fundraiserId: "fundraiser-a",
    provider: { status: "approved", reason: "", reference: "PRV-1001", at: "2026-11-02T09:00:00.000Z" },
    account: "active",
    decisions: [],
  },
  {
    fundraiserId: "fundraiser-b",
    provider: { status: "approved", reason: "", reference: "PRV-1002", at: "2026-11-02T09:05:00.000Z" },
    account: "active",
    decisions: [],
  },
  {
    fundraiserId: "fundraiser-c",
    provider: {
      status: "rejected",
      reason: "Simulated: the identity documents of the legal representative could not be verified.",
      reference: "PRV-1003",
      at: "2026-12-10T14:20:00.000Z",
    },
    account: "inactive",
    decisions: [],
  },
  {
    fundraiserId: "fundraiser-d",
    provider: {
      status: "review",
      reason: "Simulated: the bank account holder name does not match the organization's registered name.",
      reference: "PRV-1004",
      at: "2026-12-12T08:45:00.000Z",
    },
    account: "inactive",
    decisions: [],
  },
];

/** In the queue: anything the provider has not approved, or any account that is not active. */
export function needsReview(c: ReviewCase): boolean {
  return c.provider.status !== "approved" || c.account !== "active";
}

export type DecisionRefusal = "provider_rejected" | "already_active" | "account_closed" | "note_missing" | "not_in_review";

/** Which decisions the OC admin can take on this case right now. */
export function allowedActions(c: ReviewCase): DecisionAction[] {
  if (c.account === "closed") return [];
  const actions: DecisionAction[] = ["contacted", "resubmission_requested"];
  // OC never activates an account the provider rejected; only a held case can be activated.
  if (c.provider.status === "review" && c.account !== "active") actions.push("activated");
  actions.push("closed");
  return actions;
}

/** Applies one decision, or says plainly why not. Every decision is stored with name and time. */
export function decide(
  c: ReviewCase,
  input: { action: DecisionAction; note: string },
  by: { id: string; name: string },
  ids: { decisionId: string },
  at: Date,
): { ok: true; case: ReviewCase } | { ok: false; refusal: DecisionRefusal } {
  const note = input.note.trim();
  if (c.account === "closed") return { ok: false, refusal: "account_closed" };
  if (!needsReview(c)) return { ok: false, refusal: "not_in_review" };
  if (input.action === "activated") {
    if (c.provider.status === "rejected") return { ok: false, refusal: "provider_rejected" };
    if (c.account === "active") return { ok: false, refusal: "already_active" };
  }
  if ((input.action === "contacted" || input.action === "closed") && !note) return { ok: false, refusal: "note_missing" };
  const decision: Decision = { id: ids.decisionId, action: input.action, note, by: by.id, byName: by.name, at: at.toISOString() };
  const account: AccountStatus = input.action === "activated" ? "active" : input.action === "closed" ? "closed" : c.account;
  return { ok: true, case: { ...c, account, decisions: [...c.decisions, decision] } };
}
