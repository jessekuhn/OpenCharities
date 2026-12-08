/**
 * US-03 needs to know whether a recipient was ever part of a payout, to archive
 * instead of delete. Since US-04, `getPayoutHistory` in get-repository.ts answers
 * from the payout runs.
 */
export interface PayoutHistory {
  hasPastPayouts(recipientId: string): Promise<boolean>;
}
