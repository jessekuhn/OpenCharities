import type { PayoutAdapter, PayoutInstruction, PayoutResult } from "./adapter";

export interface SimulatedAdapterOptions {
  /** Recipient ids whose payouts the simulation fails, to stage reconciliation breaks. */
  failRecipientIds?: readonly string[];
  now?: () => Date;
}

/** Moves no money. Answers like a rail would, deterministically, so demos and tests repeat. */
export function createSimulatedPayoutAdapter(options: SimulatedAdapterOptions = {}): PayoutAdapter {
  const failing = new Set(options.failRecipientIds ?? []);
  const now = options.now ?? (() => new Date());
  return {
    mode: "simulation",
    send(instruction: PayoutInstruction): Promise<PayoutResult> {
      const at = now().toISOString();
      if (instruction.amountCents <= 0) {
        return Promise.resolve({
          reference: instruction.reference,
          outcome: "failed",
          railReference: null,
          failureReason: "Amount must be greater than zero.",
          at,
        });
      }
      if (failing.has(instruction.recipientId)) {
        return Promise.resolve({
          reference: instruction.reference,
          outcome: "failed",
          railReference: null,
          failureReason: "The simulated channel rejected this payout.",
          at,
        });
      }
      return Promise.resolve({
        reference: instruction.reference,
        outcome: "sent",
        railReference: `SIM-${instruction.reference}`,
        failureReason: null,
        at,
      });
    },
  };
}
