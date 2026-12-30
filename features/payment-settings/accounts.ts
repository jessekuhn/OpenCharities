import { accountBalances } from "@/features/pot/accounts";
import { getPotRepository } from "@/features/pot/get-repository";
import type { Movement } from "@/features/pot/ledger";
import { getProviderConnectionRepository } from "./get-repository";
import { connectedProviders, enabledProvider, firstAccountId, type Connections } from "./providers";

export interface AccountView {
  id: string;
  name: string;
  connected: boolean;
  main: boolean;
  balanceCents: number;
}

/** The connected money accounts, main account first, plus disconnected ones that still hold money. */
export function accountViews(connections: Connections, movements: readonly Movement[]): AccountView[] {
  const balances = accountBalances(movements, firstAccountId(connections));
  const connected = connectedProviders(connections, "account").map((p) => p.id);
  const ids = [...connected, ...[...balances.keys()].filter((id) => !connected.includes(id) && balances.get(id) !== 0)];
  return ids
    .map((id) => ({ id, name: enabledProvider(id)?.name ?? id, connected: connected.includes(id), main: id === connections.mainAccountId, balanceCents: balances.get(id) ?? 0 }))
    .sort((a, b) => Number(b.main) - Number(a.main) || Number(b.connected) - Number(a.connected));
}

export async function loadAccounts(fundraiserId: string): Promise<{ connections: Connections; accounts: AccountView[]; balances: Map<string, number>; order: string[] }> {
  const [connections, movements] = await Promise.all([getProviderConnectionRepository(fundraiserId).get(), getPotRepository(fundraiserId).movements()]);
  const accounts = accountViews(connections, movements);
  return { connections, accounts, balances: accountBalances(movements, firstAccountId(connections)), order: accounts.filter((a) => a.connected).map((a) => a.id) };
}
