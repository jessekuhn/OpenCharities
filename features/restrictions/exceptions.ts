import { FIXED_ENTRIES } from "./lists";

/**
 * US-30: the OC admin opens one OC policy list entry for one named fundraiser,
 * with a reason and an end date. The legal list has no exceptions: nothing here
 * can ever apply to it. Pure rules.
 */
export interface PolicyException {
  /** EXC-0001, shown on every payout it lets through. */
  id: string;
  /** The OC policy list entry it opens. */
  entryId: string;
  fundraiserId: string;
  reason: string;
  /** First day it no longer applies (YYYY-MM-DD, UTC): it ends automatically at 00:00 UTC that day. */
  endsOn: string;
  grantedBy: string;
  grantedByName: string;
  grantedAt: string;
  /** Set when an OC admin ends it before its date. */
  endedAt?: string;
  endedByName?: string;
}

export function isExceptionActive(e: PolicyException, now: Date): boolean {
  return !e.endedAt && now.getTime() >= Date.parse(e.grantedAt) && now.getTime() < Date.parse(`${e.endsOn}T00:00:00.000Z`);
}

export type ExceptionProblem = "entry_not_policy" | "fundraiser_unknown" | "reason_missing" | "end_date_invalid" | "end_date_past";

/** Checks a new exception. Only OC policy entries qualify; a legal entry is always refused. */
export function validateException(
  raw: { entryId?: string; fundraiserId?: string; reason?: string; endsOn?: string },
  fundraiserIds: readonly string[],
  now: Date,
): { ok: true; value: Pick<PolicyException, "entryId" | "fundraiserId" | "reason" | "endsOn"> } | { ok: false; problems: ExceptionProblem[] } {
  const entryId = (raw.entryId ?? "").trim();
  const fundraiserId = (raw.fundraiserId ?? "").trim();
  const reason = (raw.reason ?? "").trim();
  const endsOn = (raw.endsOn ?? "").trim();
  const problems: ExceptionProblem[] = [];
  if (!FIXED_ENTRIES.some((e) => e.id === entryId && e.list === "oc_policy")) problems.push("entry_not_policy");
  if (!fundraiserIds.includes(fundraiserId)) problems.push("fundraiser_unknown");
  if (!reason) problems.push("reason_missing");
  const date = /^\d{4}-\d{2}-\d{2}$/.test(endsOn) ? new Date(`${endsOn}T00:00:00.000Z`) : null;
  if (!date || Number.isNaN(date.getTime()) || date.toISOString().slice(0, 10) !== endsOn) problems.push("end_date_invalid");
  else if (date.getTime() <= now.getTime()) problems.push("end_date_past");
  if (problems.length > 0) return { ok: false, problems };
  return { ok: true, value: { entryId, fundraiserId, reason, endsOn } };
}
