import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { FUNDRAISERS } from "@/features/auth/accounts";
import { createJsonFileStore } from "@/lib/store/json-file-store";
import en from "@/messages/en.json";
import { CONNECTED_AT_START, createStoreProviderConnectionRepository, ENABLED_PROVIDERS, isConnected } from "./providers";

const at = new Date("2026-12-20T10:00:00Z");

describe("US-22 connect a payment account", () => {
  let dir: string;
  beforeEach(async () => {
    dir = await mkdtemp(path.join(tmpdir(), "oc-provider-"));
  });
  afterEach(async () => {
    await rm(dir, { recursive: true, force: true });
  });

  it("starts A, D and E connected and B (and C) not", async () => {
    const store = createJsonFileStore(dir);
    const states = await Promise.all(
      ["fundraiser-a", "fundraiser-b", "fundraiser-c", "fundraiser-d", "fundraiser-e"].map(async (f) => isConnected(await createStoreProviderConnectionRepository(store, f).get())),
    );
    expect(states).toEqual([true, false, false, true, true]);
    expect(CONNECTED_AT_START.every((f) => FUNDRAISERS.some((x) => x.id === f))).toBe(true);
  });

  it("connects only providers on the enabled list, with the provider's name, and disconnects", async () => {
    const repo = createStoreProviderConnectionRepository(createJsonFileStore(dir), "fundraiser-b");
    expect(await repo.connect("paypal", "Bo", at)).toBeNull();
    expect(await repo.get()).toBeNull();
    const c = await repo.connect("mollie-connect", "Bo", at);
    expect(c).toMatchObject({ state: "connected", providerId: "mollie-connect", accountRef: "acct_sim_fundraiser-b", connectedBy: "Bo" });
    expect(ENABLED_PROVIDERS.find((p) => p.id === c!.providerId)?.name).toMatch(/Mollie/);
    expect(isConnected(await repo.get())).toBe(true);
    expect((await repo.disconnect("Bo", at))?.state).toBe("disconnected");
    expect(isConnected(await repo.get())).toBe(false);
    expect(await repo.disconnect("Bo", at)).toBeNull();
    // A seeded connection can be disconnected too, and stays so.
    const a = createStoreProviderConnectionRepository(createJsonFileStore(dir), "fundraiser-a");
    await a.disconnect("Alex", at);
    expect(isConnected(await a.get())).toBe(false);
  });

  it("refuses new runs and pay-outs while disconnected; only admins with approved accounts connect", async () => {
    const runs = await readFile(path.join(__dirname, "../payout-runs/actions.ts"), "utf8");
    expect(runs.match(/isProviderConnected\(staff\.fundraiserId\)/g)).toHaveLength(2);
    const connect = await readFile(path.join(__dirname, "connect-actions.ts"), "utf8");
    expect(connect.match(/requireStaff\(locale, PATH, "manage_payment_settings"\)/g)).toHaveLength(2);
    expect(connect).toMatch(/if \(!enabledProvider\(providerId\)\)/);
    expect(connect).toMatch(/if \(!\(await isAccountActive\(staff\.fundraiserId\)\)\)/);
    expect(en.Runs.refusals.not_connected).toMatch(/payment account/);
    expect(en.Runs.notices.not_connected).toMatch(/payment account/);
  });
});
