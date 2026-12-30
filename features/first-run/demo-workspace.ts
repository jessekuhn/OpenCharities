import { createStorePotRepository } from "@/features/pot/repository";
import type { RecipientInput } from "@/features/recipients/recipient";
import { createStoreRecipientRepository } from "@/features/recipients/repository";
import { startConnections } from "@/features/payment-settings/providers";
import type { DocumentStore } from "@/lib/store";

/**
 * US-06: the demo data for a first-time user. Fundraiser E starts with a funded
 * pot and three verified recipients and no runs, so a newcomer can plan and pay
 * out a three-payout run. Test mode only; resettable to repeat the timed test.
 */
export const DEMO_FUNDRAISER_ID = "fundraiser-e";
export const DEMO_POT_CENTS = 300_000;
const MARKER = "demo-workspace-fundraiser-e";

export const DEMO_RECIPIENTS: readonly RecipientInput[] = [
  { name: "Hope Shelter Vienna", country: "AT", method: "bank", iban: "AT242011182221219800" },
  { name: "Lernhaus Berlin e.V.", country: "DE", method: "bank", iban: "DE05100500000190123456" },
  { name: "Stichting Voedselhulp", country: "NL", method: "bank", iban: "NL20INGB0001234567" },
];

/** Replaces E's pot, recipients and runs with the demo state. */
export async function resetDemoWorkspace(store: DocumentStore, at: Date): Promise<void> {
  await store.set(`pot-${DEMO_FUNDRAISER_ID}`, { movements: [] });
  await store.set(`recipients-${DEMO_FUNDRAISER_ID}`, { recipients: [], changes: [] });
  await store.set(`runs-${DEMO_FUNDRAISER_ID}`, { runs: [] });
  // US-22: connected to the demo provider again.
  await store.set(`provider-connection-${DEMO_FUNDRAISER_ID}`, startConnections(DEMO_FUNDRAISER_ID));
  await createStorePotRepository(store, DEMO_FUNDRAISER_ID).addTopUp(DEMO_POT_CENTS, "staff-e", at, "stripe-connect");
  const recipients = createStoreRecipientRepository(store, DEMO_FUNDRAISER_ID);
  for (const r of await recipients.add(DEMO_RECIPIENTS, at)) await recipients.verify(r.id, "staff-e", at);
  await store.set(MARKER, { seededAt: at.toISOString() });
}

let pending: Promise<void> | null = null;

/** Seeds E once (the first time anyone opens it). */
export async function ensureDemoWorkspace(store: DocumentStore, at: Date): Promise<void> {
  if (await store.get(MARKER)) return;
  pending ??= resetDemoWorkspace(store, at).finally(() => {
    pending = null;
  });
  await pending;
}

