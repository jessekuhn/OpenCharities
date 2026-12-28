/**
 * US-19: the OC review queue. The payment provider checks every fundraiser
 * account (simulated here); OC steps in only where that check did not settle the
 * case: the provider rejected the account or holds it for review.
 * Pure rules, so the screens, the actions and the tests use the same ones.
 */
/** "pending": registered, the provider has not answered yet (US-21); not in OC's queue. */
export type ProviderStatus = "pending" | "approved" | "review" | "rejected";
export type AccountStatus = "active" | "inactive" | "closed";
export type DecisionAction = "contacted" | "resubmission_requested" | "activated" | "published" | "closed";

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
  /** US-21: registered accounts. A project by an individual needs OC's approval before it is published. Demo cases: organizations. */
  kind?: "organization" | "individual";
  published?: boolean;
}

/** US-21: an individual's project that OC has not published yet (closed accounts are never published). */
export function awaitsPublishing(c: ReviewCase): boolean {
  return c.kind === "individual" && !c.published && c.account !== "closed";
}

/** US-21: donors can give only to published projects; organizations are published at once. */
export function isPublished(c: ReviewCase): boolean {
  return c.kind !== "individual" || Boolean(c.published);
}

/** US-21: a new registration waits for the provider's verification, inactive and not yet in OC's queue. */
export function registrationCase(fundraiserId: string, kind: "organization" | "individual", reference: string, at: Date): ReviewCase {
  return { fundraiserId, kind, provider: { status: "pending", reason: "", reference, at: at.toISOString() }, account: "inactive", decisions: [], ...(kind === "individual" ? { published: false } : {}) };
}

export type SimulatedVerification = Exclude<ProviderStatus, "pending">;
export const SIMULATED_REASONS: Record<SimulatedVerification, string> = {
  approved: "",
  review: "Simulated: the provider needs a second look at the identity documents.",
  rejected: "Simulated: the provider could not verify the identity or the bank account.",
};

/**
 * US-21: the provider's answer to a pending registration (simulated status update).
 * "approved" activates the account at once; "review" or "rejected" keep it
 * inactive and so put it in OC's review queue.
 */
export function applyVerification(c: ReviewCase, status: SimulatedVerification, at: Date): ReviewCase | null {
  if (c.provider.status !== "pending") return null;
  return { ...c, provider: { ...c.provider, status, reason: SIMULATED_REASONS[status], at: at.toISOString() }, account: status === "approved" ? "active" : "inactive" };
}

/**
 * A rejected fundraiser may send corrected documents to the provider at any time; one held for
 * review only after OC asked for it. Otherwise a rejected account could never become active.
 */
export function canResubmit(c: ReviewCase): boolean {
  if (c.account !== "inactive") return false;
  if (c.provider.status === "rejected") return true;
  return c.provider.status === "review" && c.decisions.some((d) => d.action === "resubmission_requested" && d.at >= c.provider.at);
}

/** Back to waiting for the provider: out of OC's queue until it answers. OC's decisions stay on record. */
export function resubmit(c: ReviewCase, at: Date): ReviewCase | null {
  return canResubmit(c) ? { ...c, provider: { ...c.provider, status: "pending", reason: "", at: at.toISOString() } } : null;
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
  if (c.provider.status === "pending") return false;
  return c.provider.status !== "approved" || c.account !== "active" || awaitsPublishing(c);
}

/** OC has decided: the account is closed, or active with nothing left to publish. Still listed, no longer an open case. */
export function isDecided(c: ReviewCase): boolean {
  return needsReview(c) && (c.account === "closed" || (c.account === "active" && !awaitsPublishing(c)));
}

export type DecisionRefusal = "provider_rejected" | "already_active" | "account_closed" | "note_missing" | "not_in_review" | "not_publishable";

/** Which decisions the OC admin can take on this case right now. */
export function allowedActions(c: ReviewCase): DecisionAction[] {
  if (c.account === "closed" || !needsReview(c)) return [];
  const actions: DecisionAction[] = ["contacted", "resubmission_requested"];
  // OC never activates an account the provider rejected; only a held case can be activated.
  if (c.provider.status === "review" && c.account !== "active") actions.push("activated");
  // US-21: an individual's project is published by OC once the account is active.
  if (awaitsPublishing(c) && c.account === "active") actions.push("published");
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
  if (input.action === "published" && !(awaitsPublishing(c) && c.account === "active")) return { ok: false, refusal: "not_publishable" };
  if ((input.action === "contacted" || input.action === "closed") && !note) return { ok: false, refusal: "note_missing" };
  const decision: Decision = { id: ids.decisionId, action: input.action, note, by: by.id, byName: by.name, at: at.toISOString() };
  const account: AccountStatus = input.action === "activated" ? "active" : input.action === "closed" ? "closed" : c.account;
  return { ok: true, case: { ...c, account, decisions: [...c.decisions, decision], ...(input.action === "published" ? { published: true } : {}) } };
}
