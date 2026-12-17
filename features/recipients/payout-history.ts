/**
 * US-03 needs to know whether a recipient was ever paid, to archive instead of
 * delete. Payouts arrive with US-04: its payout repository implements this
 * interface, and `getPayoutHistory` in get-repository.ts switches to it.
 */
export interface PayoutHistory {
  hasPastPayouts(recipientId: string): Promise<boolean>;
}

/** Until US-04 there are no payouts, so a removed recipient is deleted. */
export const NO_PAYOUTS_YET: PayoutHistory = {
  hasPastPayouts() {
    return Promise.resolve(false);
  },
};
