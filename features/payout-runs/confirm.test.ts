import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { balanceCents } from "@/features/pot/ledger";
import { createStorePotRepository } from "@/features/pot/repository";
import type { Recipient } from "@/features/recipients";
import { createStoreRecipientRepository } from "@/features/recipients/repository";
import { createJsonFileStore } from "@/lib/store/json-file-store";
import en from "@/messages/en.json";
import { createStoreConfirmationIndex } from "./confirmations";
import { createStorePayoutRunRepository } from "./repository";
import { CODE_ALPHABET, confirmPayout, formatCode, normalizeCode, reservedCents, type Payout } from "./run";

const IBAN_AT = "AT611904300234573201";
const WALLET = "0x52908400098527886E0F7030069857D2E4169EE7";

describe("US-13 recipient confirms a payout", () => {
  let dir: string;
  beforeEach(async () => {
    dir = await mkdtemp(path.join(tmpdir(), "oc-confirm-"));
  });
  afterEach(async () => {
    await rm(dir, { recursive: true, force: true });
  });

  /** €10,000 pot, three recipients, a run of €500 each, paid out (simulated): the story's starting point. */
  async function paidOutRun() {
    const store = createJsonFileStore(dir);
    const pot = createStorePotRepository(store, "fundraiser-a");
    await pot.addTopUp(1_000_000, "staff-a", new Date("2026-12-01T09:00:00Z"));
    const recipients: Recipient[] = await createStoreRecipientRepository(store, "fundraiser-a").add(
      [
        { name: "Jonas Berger", country: "AT", method: "bank", iban: IBAN_AT },
        { name: "Amina Yusuf", country: "KE", method: "wallet", walletAddress: WALLET },
        { name: "Lena Vogel", country: "AT", method: "bank", iban: IBAN_AT },
      ],
      new Date(),
    );
    const runs = createStorePayoutRunRepository(store, "fundraiser-a");
    const created = await runs.create(recipients, 50_000, balanceCents(await pot.movements()), "staff-a", new Date("2026-12-08T10:00:00Z"));
    if (!created.ok) throw new Error("expected a run");
    const index = createStoreConfirmationIndex(store);
    const secrets = await index.issue(created.run.payouts.map((p) => ({ fundraiserId: "fundraiser-a", runId: created.run.id, payoutId: p.id })));
    const { paid } = await runs.payOut(created.run.id, secrets, new Date("2026-12-08T11:00:00Z"));
    await pot.addPayouts(paid, "staff-a", new Date("2026-12-08T11:00:00Z"));
    return { store, pot, runs, index, run: (await runs.get(created.run.id))!, paid };
  }

  it("paying out marks every payout 'paid out (simulated)', gives it a link and code, and takes the money from the pot", async () => {
    const { pot, runs, run, paid } = await paidOutRun();
    expect(paid).toHaveLength(3);
    for (const p of run.payouts) {
      expect(p).toMatchObject({ state: "paid_out", paidOutAt: "2026-12-08T11:00:00.000Z" });
      expect(p.confirmToken).toMatch(/^[A-Za-z0-9_-]{22}$/);
      expect(p.confirmCode).toMatch(new RegExp(`^[${CODE_ALPHABET}]{6}$`));
    }
    expect(new Set(run.payouts.map((p) => p.confirmCode)).size).toBe(3);

    const movements = await pot.movements();
    expect(movements.filter((m) => m.kind === "payout").map((m) => [m.reference, m.amountCents])).toEqual([
      ["PO-0003", -50_000],
      ["PO-0002", -50_000],
      ["PO-0001", -50_000],
    ]);
    expect(balanceCents(movements)).toBe(850_000);
    expect(reservedCents(await runs.list())).toBe(0); // paid out, no longer reserved

    // Paying out again changes nothing and books nothing twice.
    expect((await runs.payOut(run.id, new Map(), new Date())).paid).toEqual([]);
    await pot.addPayouts(paid, "staff-a", new Date());
    expect(balanceCents(await pot.movements())).toBe(850_000);
  });

  it("given a paid-out payout, the link confirms it with a timestamp; a second confirmation is rejected politely", async () => {
    const { runs, index, run } = await paidOutRun();
    const payout = run.payouts[0];
    const ref = await index.byToken(payout.confirmToken!);
    expect(ref).toEqual({ fundraiserId: "fundraiser-a", runId: run.id, payoutId: payout.id });

    const byLink = (p: Payout) => p.confirmToken === payout.confirmToken;
    const first = await runs.confirm(run.id, payout.id, byLink, new Date("2026-12-09T08:15:00Z"));
    expect(first).toMatchObject({ ok: true, payout: { state: "confirmed", confirmedAt: "2026-12-09T08:15:00.000Z" } });

    const second = await runs.confirm(run.id, payout.id, byLink, new Date("2026-12-09T09:00:00Z"));
    expect(second).toMatchObject({ ok: false, reason: "already_confirmed", payout: { confirmedAt: "2026-12-09T08:15:00.000Z" } });
    expect(en.Confirm.alreadyConfirmed).toContain("was already confirmed on {at}");
  });

  it("the code from the SMS works the same way, typed in any case and with or without the dash", async () => {
    const { runs, index, run } = await paidOutRun();
    const payout = run.payouts[1];
    const typed = formatCode(payout.confirmCode!).toLowerCase(); // "k7m-4q2"
    const code = normalizeCode(typed);
    expect(code).toBe(payout.confirmCode);
    const ref = await index.byCode(code);
    const outcome = await runs.confirm(ref!.runId, ref!.payoutId, (p) => p.confirmCode === code, new Date());
    expect(outcome?.ok).toBe(true);
    expect((await runs.get(run.id))!.payouts.map((p) => p.state)).toEqual(["paid_out", "confirmed", "paid_out"]);
  });

  it("a wrong or unknown link or code confirms nothing", async () => {
    const { runs, index, run } = await paidOutRun();
    expect(await index.byToken("not-a-token")).toBeNull();
    expect(await index.byCode("AAAAAA")).toBeNull();
    expect(await index.byToken("__proto__")).toBeNull();
    // The right payout, but the other payout's secret: refused.
    const outcome = await runs.confirm(run.id, run.payouts[0].id, (p) => p.confirmToken === run.payouts[1].confirmToken, new Date());
    expect(outcome).toBeNull();
  });

  it("a planned payout cannot be confirmed before it is paid out", () => {
    const planned: Payout = { id: "p", reference: "PO-0001", recipientId: "r", recipientName: "X", amountCents: 1, route: "sepa-simulated", state: "planned" };
    expect(confirmPayout(planned, new Date())).toEqual({ ok: false, reason: "not_paid_out" });
  });
});
