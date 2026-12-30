import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { traceDonation } from "@/features/donations/trace";
import { accountViews } from "@/features/payment-settings/accounts";
import { startConnections } from "@/features/payment-settings/providers";
import { createJsonFileStore } from "@/lib/store/json-file-store";
import en from "@/messages/en.json";
import { accountBalances, assignAccounts, checkTransfer } from "./accounts";
import { balanceCents } from "./ledger";
import { createStorePotRepository } from "./repository";

const at = new Date("2026-12-30T10:00:00Z");

describe("money accounts", () => {
  it("splits the pot by account; a transfer moves money and leaves the pot and donor traces alone", async () => {
    const dir = await mkdtemp(path.join(tmpdir(), "oc-accounts-"));
    try {
      const pot = createStorePotRepository(createJsonFileStore(dir), "fundraiser-a");
      await pot.addTopUp(100_000, "staff-a", at); // stored without an account: belongs to the first one
      const gift = await pot.addDonation(20_000, "Mia", at, "mollie-connect");
      const move = (cents: number) =>
        pot.addTransfer({ fromAccountId: "stripe-connect", toAccountId: "mollie-connect", cents }, "staff-a", at, (m) =>
          checkTransfer("stripe-connect", "mollie-connect", cents, accountBalances(m, "stripe-connect"), ["stripe-connect", "mollie-connect"]),
        );
      expect(await move(100_001)).toEqual({ ok: false, problem: "above_balance" });
      expect(await move(30_000)).toMatchObject({ ok: true, movement: { reference: "TRF-0001", amountCents: 0 } });
      await pot.addPayouts([{ reference: "PO-0001", amountCents: 5_000, accountId: "mollie-connect" }], "staff-a", at);
      const movements = await pot.movements();
      expect(balanceCents(movements)).toBe(115_000);
      expect(Object.fromEntries(accountBalances(movements, "stripe-connect"))).toEqual({ "stripe-connect": 70_000, "mollie-connect": 45_000 });
      expect(traceDonation(gift.reference, movements, [])).toMatchObject({ inPotCents: 20_000, payouts: [], directUses: [] });
      // Mollie is not connected in this workspace, but it still holds money, so it stays visible.
      expect(accountViews(startConnections("fundraiser-a"), movements).map((a) => [a.id, a.main, a.connected, a.balanceCents])).toEqual([
        ["stripe-connect", true, true, 70_000],
        ["mollie-connect", false, false, 45_000],
      ]);
      expect(en.Pot.kinds).toHaveProperty("transfer");
    } finally {
      await rm(dir, { recursive: true, force: true });
    }
  });

  it("pays from the main account first, then from another one that holds enough", () => {
    const pay = (...cents: number[]) => cents.map((amountCents) => ({ amountCents }));
    const balances = new Map([["main", 100], ["second", 60]]);
    expect(assignAccounts(pay(60, 60, 40), balances, ["main", "second"]).assigned.map((a) => a.accountId)).toEqual(["main", "second", "main"]);
    expect(assignAccounts(pay(120), balances, ["main", "second"]).short).toHaveLength(1); // no single account covers it
    expect(assignAccounts(pay(50), balances, []).short).toHaveLength(1); // nothing connected
  });

  it("pays from the chosen account and sets that money aside before the automatic ones", () => {
    const balances = new Map([["main", 100], ["second", 100]]);
    const pay = [{ amountCents: 80 }, { amountCents: 80, accountId: "main" }];
    expect(assignAccounts(pay, balances, ["main", "second"]).assigned.map((a) => a.accountId)).toEqual(["second", "main"]);
    // A chosen account is never swapped for another one, even if that one holds enough.
    expect(assignAccounts([{ amountCents: 120, accountId: "second" }], new Map([["main", 500], ["second", 100]]), ["main", "second"]).short).toHaveLength(1);
    expect(assignAccounts([{ amountCents: 10, accountId: "gone" }], balances, ["main", "second"]).short).toHaveLength(1);
  });

  it("refuses a transfer to the same or a disconnected account", () => {
    const balances = new Map([["a", 100]]);
    expect(checkTransfer("a", "a", 10, balances, ["a", "b"])).toBe("same_account");
    expect(checkTransfer("a", "b", 10, balances, ["a"])).toBe("account_not_connected");
    expect(checkTransfer("a", "b", 100, balances, ["a", "b"])).toBeNull();
  });
});
