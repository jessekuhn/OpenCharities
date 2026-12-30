import type { AmountProblem } from "@/features/pot/ledger";

export type DonateState =
  | { status: "idle" }
  | { status: "refused"; problem: AmountProblem | "name_too_long" | "not_test_mode" | "account_inactive" | "unknown_fundraiser" | "not_published" | "not_connected"; amount: string; name: string }
  | { status: "donated"; reference: string; amountCents: number; token: string };

export const INITIAL_DONATE_STATE: DonateState = { status: "idle" };
