import type { AmountProblem } from "./ledger";

export type TopUpState =
  | { status: "idle" }
  | { status: "refused"; problem: AmountProblem | "not_test_mode" | "account_inactive" | "not_connected"; amount: string }
  | { status: "added"; reference: string; amountCents: number };

export const INITIAL_TOP_UP_STATE: TopUpState = { status: "idle" };
