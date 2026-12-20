import type { RegistrationKind } from "@/features/auth/registered";

/** US-21: what the registration form can be told. */
export type RegistrationProblem =
  | "kind_invalid"
  | "workspace_missing"
  | "workspace_too_long"
  | "name_missing"
  | "email_invalid"
  | "email_taken"
  | "password_too_short"
  | "passwords_differ"
  | "not_test_mode";

export interface RegistrationValues {
  kind: RegistrationKind;
  workspace: string;
  name: string;
  email: string;
}

export type RegistrationState = { status: "idle" } | { status: "refused"; problem: RegistrationProblem; values: RegistrationValues };

export const INITIAL_REGISTRATION_STATE: RegistrationState = { status: "idle" };
export const MAX_WORKSPACE_NAME = 80;
