import type { AmountProblem } from "@/features/pot/ledger";
import type { RunRefusal } from "./run";

export type CreateRunState =
  | { status: "idle" }
  | { status: "refused"; problem: AmountProblem | RunRefusal["reason"] | "recipient_unknown" | "not_test_mode" | "account_inactive"; amount: string; recipientIds: string[]; detail?: RunRefusal };

export const INITIAL_CREATE_RUN_STATE: CreateRunState = { status: "idle" };
