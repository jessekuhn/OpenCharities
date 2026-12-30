import { mkdir, mkdtemp, readdir, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { createStoreDonationLinkIndex } from "@/features/donations/links";
import { createStoreProviderConnectionRepository } from "@/features/payment-settings/providers";
import { needsFollowUp } from "@/features/payout-runs/proofs";
import { createStorePayoutRunRepository } from "@/features/payout-runs/repository";
import { accountBalances } from "@/features/pot/accounts";
import { balanceCents } from "@/features/pot/ledger";
import { createStorePotRepository } from "@/features/pot/repository";
import { validateRecipient } from "@/features/recipients/recipient";
import { createStoreRecipientRepository } from "@/features/recipients/repository";
import { createJsonFileStore } from "@/lib/store/json-file-store";
import { resetDataFolder } from "./data-folder";
import { seedDemoData, SHOWCASE_FUNDRAISER_ID as A, SHOWCASE_RECIPIENTS } from "./demo-data";

const now = new Date("2027-01-14T09:00:00Z");

describe("demo data", () => {
  let root: string;
  let data: string;
  beforeEach(async () => {
    root = await mkdtemp(path.join(tmpdir(), "oc-demo-"));
    data = path.join(root, "data");
  });
  afterEach(async () => {
    await rm(root, { recursive: true, force: true });
  });

  it("uses recipients the app itself would accept", () => {
    for (const r of Object.values(SHOWCASE_RECIPIENTS)) expect(validateRecipient({ ...r, sensitive: "" }), r.name).toMatchObject({ ok: true });
  });

  it("gives Fundraiser A money, history, a failed payout and one to follow up", async () => {
    const store = createJsonFileStore(data);
    const { donationToken } = await seedDemoData(store, now);
    const movements = await createStorePotRepository(store, A).movements();
    expect(balanceCents(movements)).toBe(29_000);
    expect([...accountBalances(movements, "stripe-connect").values()].reduce((a, b) => a + b, 0)).toBe(29_000);
    expect((await createStoreProviderConnectionRepository(store, A).get()).mainAccountId).toBe("stripe-connect");
    expect((await createStoreRecipientRepository(store, A).list()).filter((r) => !r.verifiedAt).map((r) => r.name)).toEqual(["Lyon Food Bank"]);

    const [second, first] = await createStorePayoutRunRepository(store, A).list();
    expect(first.payouts.map((p) => p.state).sort()).toEqual(["confirmed", "confirmed", "paid_out", "paid_out"]);
    expect(first.payouts.filter((p) => needsFollowUp(p, now))).toHaveLength(1);
    expect(second.payouts.map((p) => p.state).sort()).toEqual(["confirmed", "confirmed", "failed"]);
    expect(await createStoreDonationLinkIndex(store).byToken(donationToken)).toEqual({ fundraiserId: A, reference: "DON-0001" });
    expect(await createStorePotRepository(store, "fundraiser-b").movements()).toEqual([]);
    expect(balanceCents(await createStorePotRepository(store, "fundraiser-e").movements())).toBe(300_000);
  });

  it("keeps the old data, with its documents, as a backup", async () => {
    await mkdir(path.join(data, "documents"), { recursive: true });
    await writeFile(path.join(data, "documents", "receipt"), "old");
    const { backup } = await resetDataFolder(data, "demo", now);
    expect(await readFile(path.join(backup!, "documents", "receipt"), "utf8")).toBe("old");
    expect(await readdir(data)).toContain("runs-fundraiser-a.json");
    expect(await readdir(data)).not.toContain("documents");
    expect(await readdir(`${data}-backups`)).toEqual([path.basename(backup!)]);
  });

  it("can start empty, also without old data", async () => {
    expect(await resetDataFolder(data, "empty", now)).toEqual({ backup: null, donationToken: null });
    expect(await readdir(data)).toEqual([]);
  });
});
