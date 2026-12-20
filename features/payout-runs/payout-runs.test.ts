import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { createStorePotRepository } from "@/features/pot/repository";
import { balanceCents } from "@/features/pot/ledger";
import type { Recipient } from "@/features/recipients";
import { createStoreRecipientRepository } from "@/features/recipients/repository";
import { createJsonFileStore } from "@/lib/store/json-file-store";
import en from "@/messages/en.json";
import { createStorePayoutRunRepository } from "./repository";
import { planRun, reservedCents, runTotalCents } from "./run";

const IBAN_AT = "AT611904300234573201";
const WALLET = "0x52908400098527886E0F7030069857D2E4169EE7";

describe("US-04 payout runs", () => {
  let dir: string;
  beforeEach(async () => {
    dir = await mkdtemp(path.join(tmpdir(), "oc-runs-"));
  });
  afterEach(async () => {
    await rm(dir, { recursive: true, force: true });
  });

  async function setUp(fundraiserId = "fundraiser-a") {
    const store = createJsonFileStore(dir);
    const pot = createStorePotRepository(store, fundraiserId);
    await pot.addTopUp(1_000_000, "staff-a", new Date("2026-12-01T09:00:00Z")); // €10,000
    const recipients: Recipient[] = await createStoreRecipientRepository(store, fundraiserId).add(
      [
        { name: "Jonas Berger", country: "AT", method: "bank", iban: IBAN_AT },
        { name: "Amina Yusuf", country: "KE", method: "wallet", walletAddress: WALLET },
        { name: "Lena Vogel", country: "AT", method: "bank", iban: IBAN_AT },
      ],
      new Date(),
    );
    const balance = balanceCents(await pot.movements());
    return { store, recipients, balance, runs: createStorePayoutRunRepository(store, fundraiserId) };
  }

  it("given a pot of €10,000 and three recipients, a run of €500 each lists three planned payouts and reserves €1,500", async () => {
    const { recipients, balance, runs } = await setUp();
    const result = await runs.create(recipients, 50_000, balance, "staff-a", new Date("2026-12-08T10:00:00Z"));
    if (!result.ok) throw new Error("expected the run to be planned");

    const { run } = result;
    expect(run.reference).toBe("RUN-0001");
    expect(run.payouts).toHaveLength(3);
    expect(new Set(run.payouts.map((p) => p.reference)).size).toBe(3);
    expect(run.payouts.map((p) => [p.reference, p.recipientId, p.amountCents, p.route, p.state])).toEqual([
      ["PO-0001", recipients[0].id, 50_000, "sepa-simulated", "planned"],
      ["PO-0002", recipients[1].id, 50_000, "wallet-testnet-simulated", "planned"],
      ["PO-0003", recipients[2].id, 50_000, "sepa-simulated", "planned"],
    ]);
    expect(runTotalCents(run)).toBe(150_000);
    expect(reservedCents(await runs.list())).toBe(150_000); // the pot shows €1,500 reserved
    expect(await runs.get(run.id)).toEqual(run);
  });

  it("refuses a run above what is available and explains with the numbers", async () => {
    const { recipients, balance, runs } = await setUp();
    expect(await runs.create(recipients, 400_000, balance, "staff-a", new Date())).toEqual({
      ok: false,
      refusal: { reason: "above_available", neededCents: 1_200_000, availableCents: 1_000_000, balanceCents: 1_000_000, reservedCents: 0 },
    });
    expect(await runs.list()).toEqual([]);

    // A second run may only use what the first one left: €10,000 − €1,500 = €8,500.
    await runs.create(recipients, 50_000, balance, "staff-a", new Date());
    const second = await runs.create(recipients, 300_000, balance, "staff-a", new Date());
    expect(second).toMatchObject({ ok: false, refusal: { availableCents: 850_000, reservedCents: 150_000 } });
    const third = await runs.create(recipients.slice(0, 2), 50_000, balance, "staff-a", new Date());
    expect(third.ok && third.run.payouts.map((p) => p.reference)).toEqual(["PO-0004", "PO-0005"]);
  });

  it("refuses an empty selection and a zero amount", () => {
    const ids = { runId: "r", payoutId: () => "p" };
    expect(planRun({ recipients: [], amountEachCents: 500, balanceCents: 1000, existingRuns: [] }, ids, "staff-a", new Date())).toEqual({
      ok: false,
      refusal: { reason: "no_recipients" },
    });
    const one = [{ id: "x", name: "X", method: "bank" }] as unknown as Recipient[];
    expect(planRun({ recipients: one, amountEachCents: 0, balanceCents: 1000, existingRuns: [] }, ids, "staff-a", new Date())).toEqual({
      ok: false,
      refusal: { reason: "amount_not_positive" },
    });
  });

  it("keeps runs per fundraiser (US-01) and tells US-03 which recipients have payouts", async () => {
    const { store, recipients, balance, runs } = await setUp();
    const result = await runs.create(recipients.slice(0, 1), 50_000, balance, "staff-a", new Date());
    if (!result.ok) throw new Error("expected a run");
    expect(await runs.hasPayoutsFor(recipients[0].id)).toBe(true);
    expect(await runs.hasPayoutsFor(recipients[1].id)).toBe(false);

    const b = createStorePayoutRunRepository(store, "fundraiser-b");
    expect(await b.list()).toEqual([]);
    expect(await b.get(result.run.id)).toBeNull();
    expect(await b.hasPayoutsFor(recipients[0].id)).toBe(false);
  });

  it("has a message for every refusal, route and state", () => {
    for (const key of ["amount_missing", "amount_invalid", "amount_not_positive", "amount_too_large", "no_recipients", "recipient_unknown", "above_available", "not_test_mode"]) {
      expect(en.Runs.refusals).toHaveProperty(key);
    }
    expect(Object.keys(en.Runs.routes)).toEqual(["sepa-simulated", "swift-simulated", "wallet-testnet-simulated", "mobile-money-simulated", "stablecoin-offramp-simulated"]);
    expect(Object.keys(en.Runs.states)).toEqual(["planned", "paid_out", "confirmed", "blocked", "failed", "stuck"]);
  });
});
