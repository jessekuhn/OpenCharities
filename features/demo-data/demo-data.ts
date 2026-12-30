import { resetDemoWorkspace } from "@/features/first-run/demo-workspace";
import { createStoreDonationLinkIndex } from "@/features/donations/links";
import { createStoreProviderConnectionRepository } from "@/features/payment-settings/providers";
import { createStoreConfirmationIndex } from "@/features/payout-runs/confirmations";
import { recordPhoneCheck } from "@/features/payout-runs/proof-changes";
import { createStorePayoutRunRepository } from "@/features/payout-runs/repository";
import { defaultPlan, routeRecipient } from "@/features/payout-runs/route-plan";
import { routeFor, simulatedProviderOutcome } from "@/features/payout-runs/run";
import { accountBalances, assignAccounts } from "@/features/pot/accounts";
import { balanceCents } from "@/features/pot/ledger";
import { createStorePotRepository } from "@/features/pot/repository";
import { createStoreProofLinkIndex } from "@/features/proof/links";
import { countryName, type Recipient, type RecipientInput } from "@/features/recipients/recipient";
import { createStoreRecipientRepository } from "@/features/recipients/repository";
import { findBlocks, FIXED_ENTRIES } from "@/features/restrictions/lists";
import type { DocumentStore } from "@/lib/store";

/**
 * The prepared state for the demo (docs/demo-script.md): Fundraiser A has two weeks of
 * history, so every screen has something to show; E starts its first run; B, C and D are
 * untouched. The pot is kept small on purpose: money is spent first in, first out, so a gift
 * made during the demo reaches the run paid out during the demo. Everything goes through the same repositories as the app. Fictional data only.
 */
export const SHOWCASE_FUNDRAISER_ID = "fundraiser-a";
const STAFF = "staff-a";
const DAY = 86_400_000;

export const SHOWCASE_RECIPIENTS = {
  vienna: { name: "Hope Shelter Vienna", country: "AT", method: "bank", iban: "AT611904300234573201" },
  berlin: { name: "Lernhaus Berlin e.V.", country: "DE", method: "bank", iban: "DE89370400440532013000" },
  kampala: { name: "Kampala Food Relief", country: "UG", method: "mobile", mobileMoney: "+256772123456" },
  nairobi: { name: "Nairobi School Kitchen", country: "KE", method: "wallet", walletAddress: "0x52908400098527886E0F7030069857D2E4169EE7" },
  // Donors and the public proof page never see this name (US-14).
  warsaw: { name: "Safe House Warsaw", country: "PL", method: "bank", iban: "PL61109010140000071219812874", sensitive: true },
  // Details ending 0000 are rejected by the simulated provider; the wallet is the way out (US-09).
  hamburg: { name: "Hamburg Harbor Aid", country: "DE", method: "bank", iban: "DE32370400441234560000", walletAddress: "0x8617E340B3D01FA5F11F306F4090FD50E238070D" },
  // Not verified yet: planned payouts are blocked until someone verifies it (US-05).
  lyon: { name: "Lyon Food Bank", country: "FR", method: "bank", iban: "FR1420041010050500013M02606" },
  // On the simulated legal list: always blocked (US-30).
  sanctioned: { name: "Test Sanctioned Person", country: "DE", method: "bank", iban: "DE75512108001245126199" },
} satisfies Record<string, RecipientInput>;
type Key = keyof typeof SHOWCASE_RECIPIENTS;

/** Fills an empty store. Returns the first donor's link token, to show the donor view. */
export async function seedDemoData(store: DocumentStore, now: Date): Promise<{ donationToken: string }> {
  const daysAgo = (days: number) => new Date(now.getTime() - days * DAY);
  const pot = createStorePotRepository(store, SHOWCASE_FUNDRAISER_ID);
  const runs = createStorePayoutRunRepository(store, SHOWCASE_FUNDRAISER_ID);
  const connections = createStoreProviderConnectionRepository(store, SHOWCASE_FUNDRAISER_ID);
  const donationLinks = createStoreDonationLinkIndex(store);

  await connections.connect("mollie-connect", STAFF, daysAgo(21));
  const repository = createStoreRecipientRepository(store, SHOWCASE_FUNDRAISER_ID);
  const added = await repository.add(Object.values(SHOWCASE_RECIPIENTS), daysAgo(20));
  const recipient = Object.fromEntries(Object.keys(SHOWCASE_RECIPIENTS).map((key, i) => [key, added[i]])) as Record<Key, Recipient>;
  for (const [key, r] of Object.entries(recipient)) if (key !== "lyon") await repository.verify(r.id, STAFF, daysAgo(20));

  const donate = async (cents: number, name: string, days: number) => {
    const { reference } = await pot.addDonation(cents, name, daysAgo(days), "stripe-connect");
    return donationLinks.issue({ fundraiserId: SHOWCASE_FUNDRAISER_ID, reference });
  };

  /** Plans and pays out one run, as createRunAction and payOutRunAction do. */
  const payOut = async (keys: readonly Key[], cents: number, days: number) => {
    const connected = await connections.get();
    const chosen = (await repository.list()).filter((r) => keys.some((k) => recipient[k].id === r.id));
    const created = await runs.create(
      chosen,
      cents,
      balanceCents(await pot.movements()),
      STAFF,
      daysAgo(days),
      (r) => findBlocks(r, FIXED_ENTRIES, countryName, []),
      undefined,
      (r) => defaultPlan(routeFor(r), routeRecipient(r), connected),
    );
    if (!created.ok) throw new Error(`Demo run refused: ${created.refusal.reason}`);
    const { id: runId, payouts } = created.run;
    const fails = new Map(
      payouts.flatMap((p) => {
        const failure = simulatedProviderOutcome(chosen.find((r) => r.id === p.recipientId)!, p.route, p.destination);
        return failure ? [[p.id, failure] as const] : [];
      }),
    );
    const payable = payouts.filter((p) => p.state === "planned" && !fails.has(p.id));
    const { assigned, short } = assignAccounts(payable, accountBalances(await pot.movements(), "stripe-connect"), ["stripe-connect", "mollie-connect"]);
    if (short.length > 0) throw new Error("Demo run refused: no account holds enough.");
    const secrets = await createStoreConfirmationIndex(store).issue(payable.map((p) => ({ fundraiserId: SHOWCASE_FUNDRAISER_ID, runId, payoutId: p.id })));
    await runs.payOut(runId, secrets, daysAgo(days), new Map(), fails);
    await pot.addPayouts(assigned.map(({ payment, accountId }) => ({ ...payment, accountId })), STAFF, daysAgo(days));
    await createStoreProofLinkIndex(store).linkFor({ fundraiserId: SHOWCASE_FUNDRAISER_ID, runId });
    const payoutOf = (key: Key) => payouts.find((p) => p.recipientId === recipient[key].id)!.id;
    return { runId, payoutOf, confirm: (key: Key, daysBefore: number) => runs.confirm(runId, payoutOf(key), () => true, daysAgo(daysBefore)) };
  };

  // First run, 16 days ago: two confirmed, one checked by phone, one without proof for over 14 days (US-27).
  const donationToken = await donate(25_000, "Demo Donor", 19);
  await pot.addTopUp(30_000, STAFF, daysAgo(18), "stripe-connect");
  const first = await payOut(["vienna", "berlin", "kampala", "nairobi"], 10_000, 16);
  await first.confirm("vienna", 15);
  await first.confirm("kampala", 15);
  await runs.updateRun(first.runId, (run) =>
    recordPhoneCheck(run, first.payoutOf("berlin"), { at: daysAgo(13).toISOString(), byName: "Alex (staff, A)", note: "Money arrived on the same day.", outcome: "received" }),
  );

  // Second run, 5 days ago: two confirmed, one rejected by the provider.
  await donate(10_000, "", 9);
  await pot.addTopUp(30_000, STAFF, daysAgo(6), "mollie-connect");
  const second = await payOut(["vienna", "warsaw", "hamburg"], 15_000, 5);
  await second.confirm("vienna", 4);
  await second.confirm("warsaw", 4);

  // Spent directly, no receipt yet (US-25).
  await pot.addDirectUse(
    8_000,
    { category: "food", note: "Groceries for the winter kitchen", usedOn: daysAgo(3).toISOString().slice(0, 10) },
    STAFF,
    daysAgo(3),
    (movements) => balanceCents(movements),
    "stripe-connect",
  );
  await donate(12_000, "Second Demo Donor", 1);

  await resetDemoWorkspace(store, now);
  return { donationToken };
}
