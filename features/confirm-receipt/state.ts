/** What the recipient sees after trying to confirm (US-13). */
export interface ReceiptView {
  reference: string;
  amountCents: number;
  fundraiser: string;
  /** When the payout was confirmed (now, or the first time). */
  confirmedAt: string;
}

export type ConfirmState =
  | { status: "idle" }
  | { status: "confirmed"; receipt: ReceiptView }
  | { status: "already_confirmed"; receipt: ReceiptView }
  | { status: "not_found"; code?: string }
  | { status: "code_missing" };

export const INITIAL_CONFIRM_STATE: ConfirmState = { status: "idle" };
