/** Lifecycle of one payout. See docs/aid-distribution-model.md. */
export type PayoutState = "planned" | "sent" | "delivered" | "confirmed" | "failed" | "cancelled";

const NEXT: Record<PayoutState, readonly PayoutState[]> = {
  // A rail can refuse an instruction outright, so a planned payout may fail without ever being sent.
  planned: ["sent", "failed", "cancelled"],
  sent: ["delivered", "failed"],
  delivered: ["confirmed", "failed"],
  confirmed: [],
  failed: [],
  cancelled: [],
};

export function canTransition(from: PayoutState, to: PayoutState): boolean {
  return NEXT[from].includes(to);
}

/** Throws on an illegal transition, so a bug can never mark an unsent payout as confirmed. */
export function transition(from: PayoutState, to: PayoutState): PayoutState {
  if (!canTransition(from, to)) throw new Error(`Payout cannot move from ${from} to ${to}.`);
  return to;
}

export function isFinal(state: PayoutState): boolean {
  return NEXT[state].length === 0;
}
