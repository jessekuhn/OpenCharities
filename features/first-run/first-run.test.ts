import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { DEMO_ACCOUNTS } from "@/features/auth/accounts";
import { createStorePayoutRunRepository } from "@/features/payout-runs/repository";
import { createStorePotRepository } from "@/features/pot/repository";
import { balanceCents } from "@/features/pot/ledger";
import { createStoreRecipientRepository } from "@/features/recipients/repository";
import { validateRecipient } from "@/features/recipients/recipient";
import { createJsonFileStore } from "@/lib/store/json-file-store";
import { firstRunSteps } from "./checklist";
import { DEMO_FUNDRAISER_ID, DEMO_RECIPIENTS, ensureDemoWorkspace, resetDemoWorkspace } from "./demo-workspace";

const at = new Date("2026-12-20T10:00:00Z");

describe("US-06 first-run demo workspace", () => {
  let dir: string;
  beforeEach(async () => {
    dir = await mkdtemp(path.join(tmpdir(), "oc-first-"));
  });
  afterEach(async () => {
    await rm(dir, { recursive: true, force: true });
  });

  it("has a demo login and valid demo recipients", () => {
    expect(DEMO_ACCOUNTS.find((a) => a.fundraiserId === DEMO_FUNDRAISER_ID)).toMatchObject({ email: "staff-e@example.org", demoPassword: "test-pass-e" });
    for (const r of DEMO_RECIPIENTS) expect(validateRecipient({ ...r, sensitive: "" }).ok).toBe(true);
  });

  it("starts with €3,000, three verified recipients and no runs, seeded once, and can be reset", async () => {
    const store = createJsonFileStore(dir);
    await Promise.all([ensureDemoWorkspace(store, at), ensureDemoWorkspace(store, at)]);
    const pot = createStorePotRepository(store, DEMO_FUNDRAISER_ID);
    const recipients = createStoreRecipientRepository(store, DEMO_FUNDRAISER_ID);
    const runs = createStorePayoutRunRepository(store, DEMO_FUNDRAISER_ID);
    expect(balanceCents(await pot.movements())).toBe(300_000);
    expect((await recipients.list()).filter((r) => r.verifiedAt)).toHaveLength(3);
    expect(await runs.list()).toEqual([]);

    // A first run, then a reset brings back the start.
    const list = await recipients.list();
    await runs.create(list, 10_000, 300_000, "staff-e", at);
    await ensureDemoWorkspace(store, at); // already seeded: keeps the run
    expect(await runs.list()).toHaveLength(1);
    await resetDemoWorkspace(store, at);
    expect(await runs.list()).toEqual([]);
    expect(await pot.movements()).toHaveLength(1);
    expect(await recipients.list()).toHaveLength(3);
  });
});

describe("US-06 first-run checklist", () => {
  const verified = { status: "active", verifiedAt: "x" } as never;
  it("checks the five steps, the money account first, from the workspace's data and links to the next screen", () => {
    expect(firstRunSteps({ connected: false, balanceCents: 0, recipients: [], runs: [] }).map((s) => s.done)).toEqual([false, false, false, false, false]);
    expect(firstRunSteps({ connected: true, balanceCents: 300_000, recipients: [verified], runs: [] }).map((s) => s.done)).toEqual([true, true, true, false, false]);
    const planned = { id: "run-1", createdAt: "2026-12-20", payouts: [{ state: "planned" }] } as never;
    const steps = firstRunSteps({ connected: true, balanceCents: 300_000, recipients: [verified], runs: [planned] });
    expect(steps.map((s) => s.done)).toEqual([true, true, true, true, false]);
    expect(steps[4].href).toBe("/runs/run-1");
    const paid = { id: "run-1", createdAt: "2026-12-20", payouts: [{ state: "paid_out" }] } as never;
    expect(firstRunSteps({ connected: true, balanceCents: 0, recipients: [verified], runs: [paid] }).every((s) => s.done)).toBe(true);
  });

  it("resets only the demo workspace, only in test mode, for staff who plan", async () => {
    const action = await readFile(path.join(__dirname, "actions.ts"), "utf8");
    expect(action).toMatch(/requireStaff\(locale, "\/overview", "plan"\)/);
    expect(action).toMatch(/staff\.fundraiserId !== DEMO_FUNDRAISER_ID \|\| getRefusedLiveKeyNames\(\)\.length > 0/);
  });
});
