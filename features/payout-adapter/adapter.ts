import type { CashOutChannel } from "@/lib/oc-api";

/** What the planner hands to the rail for one payout. The adapter never sees names or phone numbers. */
export interface PayoutInstruction {
  reference: string;
  ngoId: string;
  recipientId: string;
  cashOutChannel: CashOutChannel;
  amountCents: number;
}

export interface PayoutResult {
  reference: string;
  outcome: "sent" | "failed";
  /** The rail's own id for the payout, used to reconcile both sides. */
  railReference: string | null;
  /** Plain-language reason when outcome is failed. */
  failureReason: string | null;
  at: string;
}

/**
 * The seam between the planner and whatever moves the money. Today only the
 * simulation exists; a testnet leg or a real provider is another
 * implementation of this interface, and the planner does not change.
 */
export interface PayoutAdapter {
  readonly mode: "simulation" | "testnet" | "provider";
  send(instruction: PayoutInstruction): Promise<PayoutResult>;
}
