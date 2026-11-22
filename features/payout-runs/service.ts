import { transition, type PayoutAdapter } from "@/features/payout-adapter";
import { buildPlan, localNow, PUBLISHED_RULES, type PlannerRules, type PlanRequest, type PlanResult } from "@/features/payout-planner";
import type { Ngo, Recipient } from "@/lib/oc-api";
import { InsufficientFundsError, type NotificationKind, type RunStore, type StoredPayout, type StoredRun } from "./store";

export const PLANNERS = "planners";
export const recipientAudience = (recipientId: string) => `recipient:${recipientId}`;

/** Records something a person should hear about; the notification bell picks it up. */
async function notify(
  store: RunStore,
  at: Date,
  audience: string,
  kind: NotificationKind,
  params: Record<string, string | number>,
  href: string,
): Promise<void> {
  await store.addNotification({ id: globalThis.crypto.randomUUID(), at: at.toISOString(), audience, kind, params, href });
}

/** Who is acting. Structurally the same as the access feature's SessionUser. */
export interface Actor {
  displayName: string;
  roles: readonly string[];
  recipientId: string | null;
}

export class NotAllowedError extends Error {
  constructor(action: string) {
    super(`Not allowed: ${action}.`);
    this.name = "NotAllowedError";
  }
}

function requireRole(actor: Actor | null, role: string, action: string): asserts actor is Actor {
  if (!actor?.roles.includes(role)) throw new NotAllowedError(action);
}

export interface PlanningDeps {
  store: RunStore;
  ngos: Ngo[];
  recipients: Recipient[];
  now: Date;
  rules?: PlannerRules;
  newId?: () => string;
}

/** The NGO as the platform sees it, with any KYB decision taken in this tool applied on top. */
export async function effectiveNgo(ngo: Ngo | undefined, store: RunStore): Promise<Ngo | undefined> {
  if (!ngo) return undefined;
  const decision = await store.kybDecision(ngo.id);
  return decision ? { ...ngo, kybStatus: decision.decision } : ngo;
}

/** Validates and plans without saving anything. */
export async function previewRun(request: PlanRequest, deps: PlanningDeps): Promise<PlanResult> {
  const ngo = await effectiveNgo(
    deps.ngos.find((n) => n.id === request.ngoId),
    deps.store,
  );
  return buildPlan(request, {
    ngo,
    recipients: deps.recipients,
    potBalanceCents: ngo ? await deps.store.potBalanceCents(ngo.id) : 0,
    now: deps.now,
    rules: deps.rules ?? PUBLISHED_RULES,
    newId: deps.newId,
  });
}

/** Plans the run, saves it and allocates its total from the NGO's pot. Planners only. */
export async function createRun(request: PlanRequest, actor: Actor | null, deps: PlanningDeps): Promise<PlanResult> {
  requireRole(actor, "planner", "create a payout run");
  const result = await previewRun(request, deps);
  if (!result.ok) return result;
  const { plan } = result;
  const at = deps.now.toISOString();
  const payouts: StoredPayout[] = plan.groups
    .flatMap((g) => g.payouts)
    .map((p) => ({
      ...p,
      runId: plan.id,
      ngoId: plan.ngoId,
      railReference: null,
      failureReason: null,
      history: [{ state: "planned", at, by: actor.displayName, note: null }],
    }));
  const run: StoredRun = {
    id: plan.id,
    ngoId: plan.ngoId,
    ngoName: plan.ngoName,
    createdAt: at,
    createdBy: actor.displayName,
    totalCents: plan.totalCents,
    potBalanceBeforeCents: plan.potBalanceCents,
    days: plan.days,
    deferredCount: plan.deferredCount,
    channels: plan.groups.map((g) => g.cashOutChannel),
    payoutReferences: payouts.map((p) => p.reference),
  };
  try {
    await deps.store.saveRun(run, payouts);
  } catch (err) {
    if (err instanceof InsufficientFundsError) {
      return { ok: false, error: { code: "insufficient_funds", balanceCents: err.balanceCents, neededCents: err.neededCents } };
    }
    throw err;
  }
  await notify(deps.store, deps.now, PLANNERS, "run_created", { runId: run.id, ngoId: run.ngoId, count: payouts.length, totalCents: run.totalCents }, `/runs/${run.id}`);
  return result;
}

export interface ExecuteSummary {
  sent: number;
  failed: number;
  /** Planned payouts left alone because they are scheduled for a later day. */
  waiting: number;
}

/**
 * Hands the run's planned payouts to the payout adapter. "due" sends what is
 * scheduled for today or earlier; "all" also sends later days, which the
 * simulation offers so a demo does not depend on the time of day.
 */
export async function executeRun(
  runId: string,
  scope: "due" | "all",
  actor: Actor | null,
  deps: { store: RunStore; adapter: PayoutAdapter; now: Date; rules?: PlannerRules },
): Promise<ExecuteSummary> {
  requireRole(actor, "planner", "execute a payout run");
  const today = localNow(deps.now, (deps.rules ?? PUBLISHED_RULES).timeZone).date;
  const summary: ExecuteSummary = { sent: 0, failed: 0, waiting: 0 };
  for (const payout of await deps.store.listPayouts({ runId })) {
    if (payout.state !== "planned") continue;
    if (scope === "due" && payout.scheduledDate > today) {
      summary.waiting++;
      continue;
    }
    const result = await deps.adapter.send({
      reference: payout.reference,
      ngoId: payout.ngoId,
      recipientId: payout.recipientId,
      cashOutChannel: payout.cashOutChannel,
      amountCents: payout.amountCents,
    });
    if (result.outcome === "sent") {
      payout.state = transition(payout.state, "sent");
      payout.railReference = result.railReference;
      payout.history.push({ state: "sent", at: result.at, by: actor.displayName, note: result.railReference });
      if (deps.adapter.mode === "simulation") {
        // The simulated channel makes the money available at once.
        payout.state = transition(payout.state, "delivered");
        payout.history.push({ state: "delivered", at: result.at, by: "simulated channel", note: null });
      }
      summary.sent++;
      if (payout.state === "delivered") {
        await notify(deps.store, deps.now, recipientAudience(payout.recipientId), "payout_ready", { reference: payout.reference, amountCents: payout.amountCents }, "/my-payouts");
      }
    } else {
      payout.state = transition(payout.state, "failed");
      payout.failureReason = result.failureReason;
      payout.history.push({ state: "failed", at: result.at, by: actor.displayName, note: result.failureReason });
      summary.failed++;
    }
    await deps.store.savePayout(payout);
  }
  if (summary.sent + summary.failed > 0) {
    await notify(deps.store, deps.now, PLANNERS, "run_executed", { runId, sent: summary.sent, failed: summary.failed }, `/runs/${runId}`);
  }
  return summary;
}

export type ConfirmResult =
  | { ok: true; state: "confirmed" | "failed" }
  | { ok: false; reason: "not_found" | "not_yours" | "not_delivered" };

/** The recipient says whether the money arrived. Only the payout's own recipient may answer. */
export async function confirmPayout(
  reference: string,
  received: boolean,
  actor: Actor | null,
  deps: { store: RunStore; now: Date },
): Promise<ConfirmResult> {
  requireRole(actor, "recipient", "confirm a payout");
  const payout = await deps.store.getPayout(reference);
  if (!payout) return { ok: false, reason: "not_found" };
  if (payout.recipientId !== actor.recipientId) return { ok: false, reason: "not_yours" };
  if (payout.state !== "delivered") return { ok: false, reason: "not_delivered" };
  const state = received ? "confirmed" : "failed";
  payout.state = transition(payout.state, state);
  if (!received) payout.failureReason = "The recipient reported that the money did not arrive.";
  payout.history.push({
    state,
    at: deps.now.toISOString(),
    by: `recipient ${payout.recipientId}`,
    note: received ? null : payout.failureReason,
  });
  await deps.store.savePayout(payout);
  await notify(
    deps.store,
    deps.now,
    PLANNERS,
    received ? "payout_confirmed" : "payout_disputed",
    { reference: payout.reference, recipientId: payout.recipientId },
    `/payouts/${payout.reference}`,
  );
  return { ok: true, state };
}

/** Records a named KYB approval. Reviewers only; the reviewer name must not be empty. */
export async function approveNgo(
  ngoId: string,
  reviewerName: string,
  actor: Actor | null,
  deps: { store: RunStore; now: Date },
): Promise<{ ok: true } | { ok: false; reason: "reviewer_missing" }> {
  requireRole(actor, "reviewer", "approve an NGO");
  const name = reviewerName.trim();
  if (!name) return { ok: false, reason: "reviewer_missing" };
  await deps.store.saveKybDecision({ ngoId, decision: "approved", reviewerName: name, decidedAt: deps.now.toISOString() });
  await notify(deps.store, deps.now, PLANNERS, "ngo_approved", { ngoId, reviewer: name }, `/onboarding/${ngoId}`);
  return { ok: true };
}
