import type { Movement } from "./ledger";

/**
 * How much of the pot sits in each money account. Like the pot's balance it is never stored:
 * every movement names its account, and a transfer moves money between two accounts without
 * changing the pot. Pure; amounts are integer euro cents.
 */
export function accountBalances(movements: readonly Movement[], fallbackAccountId: string | null): Map<string, number> {
  const balances = new Map<string, number>();
  const add = (id: string | null | undefined, cents: number) => {
    if (id) balances.set(id, (balances.get(id) ?? 0) + cents);
  };
  for (const m of movements) {
    if (m.transfer) {
      add(m.transfer.fromAccountId, -m.transfer.cents);
      add(m.transfer.toAccountId, m.transfer.cents);
    } else add(m.accountId ?? fallbackAccountId, m.amountCents);
  }
  return balances;
}

/**
 * Picks the account each payment leaves from: the first in `order` (main account first) that still
 * holds enough. Payments no single account can cover are returned as `short`.
 */
export function assignAccounts<T extends { amountCents: number }>(
  payments: readonly T[],
  balances: ReadonlyMap<string, number>,
  order: readonly string[],
): { assigned: { payment: T; accountId: string }[]; short: T[] } {
  const left = new Map(balances);
  const assigned: { payment: T; accountId: string }[] = [];
  const short: T[] = [];
  for (const payment of payments) {
    const accountId = order.find((id) => (left.get(id) ?? 0) >= payment.amountCents);
    if (!accountId) {
      short.push(payment);
      continue;
    }
    left.set(accountId, left.get(accountId)! - payment.amountCents);
    assigned.push({ payment, accountId });
  }
  return { assigned, short };
}

export type TransferProblem = "same_account" | "account_not_connected" | "above_balance";

export function checkTransfer(fromAccountId: string, toAccountId: string, cents: number, balances: ReadonlyMap<string, number>, connected: readonly string[]): TransferProblem | null {
  if (!connected.includes(fromAccountId) || !connected.includes(toAccountId)) return "account_not_connected";
  if (fromAccountId === toAccountId) return "same_account";
  return cents > (balances.get(fromAccountId) ?? 0) ? "above_balance" : null;
}
