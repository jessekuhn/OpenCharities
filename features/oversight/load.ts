import { FUNDRAISERS, OC_FUNDRAISER_ID } from "@/features/auth/accounts";
import { getPayoutRunRepository } from "@/features/payout-runs/get-repository";

/** US-20: every fundraiser except OpenCharities itself. */
export const OVERSEEN = FUNDRAISERS.filter((f) => f.id !== OC_FUNDRAISER_ID);

export async function loadAllRuns() {
  return Promise.all(OVERSEEN.map(async (f) => ({ fundraiserId: f.id, runs: await getPayoutRunRepository(f.id).list() })));
}

export async function loadRun(fundraiserId: string, runId: string) {
  if (!OVERSEEN.some((f) => f.id === fundraiserId)) return null;
  return getPayoutRunRepository(fundraiserId).get(runId);
}
