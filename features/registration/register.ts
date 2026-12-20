import { randomBytes } from "node:crypto";
import type { RegisteredFundraiser, RegistrationKind, RegistrationsDocument } from "@/features/auth/registered";
import { REGISTRATIONS_DOCUMENT } from "@/features/auth/registered";
import type { TeamRepository } from "@/features/auth/team";
import { registrationCase } from "@/features/review/cases";
import type { ReviewRepository } from "@/features/review/repository";
import type { DocumentStore } from "@/lib/store";
import { MAX_WORKSPACE_NAME, type RegistrationProblem } from "./state";

export interface RegistrationInput {
  kind: string;
  workspace: string;
  name: string;
  email: string;
  password: string;
  passwordAgain: string;
}

/**
 * US-21: registers an organization, or an individual for a project. Creates the
 * workspace, its first administrator (signed in right after) and its review
 * case, which waits for the payment provider's verification: inactive, and not
 * in OC's queue until the provider answers "under review" or "rejected".
 */
export async function register(
  input: RegistrationInput,
  deps: { store: DocumentStore; team: TeamRepository; reviews: ReviewRepository },
  now: Date,
): Promise<{ ok: true; fundraiserId: string; memberId: string } | { ok: false; problem: RegistrationProblem }> {
  const kind = input.kind as RegistrationKind;
  if (kind !== "organization" && kind !== "individual") return { ok: false, problem: "kind_invalid" };
  const workspace = input.workspace.trim().replace(/\s+/g, " ");
  if (workspace === "") return { ok: false, problem: "workspace_missing" };
  if (workspace.length > MAX_WORKSPACE_NAME) return { ok: false, problem: "workspace_too_long" };

  const fundraiserId = `fundraiser-${randomBytes(5).toString("hex")}`;
  const member = await deps.team.register({ fundraiserId, name: input.name, email: input.email, password: input.password, passwordAgain: input.passwordAgain }, now);
  if (!member.ok) return { ok: false, problem: member.refusal as RegistrationProblem };

  const entry: RegisteredFundraiser = { id: fundraiserId, name: workspace, kind, createdAt: now.toISOString() };
  await deps.store.update<RegistrationsDocument>(REGISTRATIONS_DOCUMENT, (doc) => ({ fundraisers: { ...(doc?.fundraisers ?? {}), [fundraiserId]: entry } }));
  await deps.reviews.register(registrationCase(fundraiserId, kind, `PRV-${randomBytes(3).toString("hex").toUpperCase()}`, now));
  return { ok: true, fundraiserId, memberId: member.member.id };
}
