import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { FUNDRAISERS } from "@/features/auth/accounts";
import { createJsonFileStore } from "@/lib/store/json-file-store";
import en from "@/messages/en.json";
import { CONNECTED_AT_START, connectedProviders, createStoreProviderConnectionRepository, ENABLED_PROVIDERS, firstAccountId, isConnected, mainAccount, OFFRAMP_COUNTRIES } from "./providers";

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

  it("connects only providers on the enabled list and disconnects them", async () => {
    const repo = createStoreProviderConnectionRepository(createJsonFileStore(dir), "fundraiser-b");
    expect(await repo.connect("paypal", "Bo", at)).toBeNull();
    expect(await repo.get()).toEqual({ list: [], mainAccountId: null });
    expect(await repo.connect("mollie-connect", "Bo", at)).toMatchObject({ state: "connected", providerId: "mollie-connect", accountRef: "acct_sim_mollie_fundraiser-b", connectedBy: "Bo" });
    expect(mainAccount(await repo.get())?.name).toMatch(/Mollie/); // the first money account is the main one
    expect((await repo.disconnect("mollie-connect", "Bo", at))?.state).toBe("disconnected");
    expect(isConnected(await repo.get())).toBe(false);
    expect(await repo.disconnect("mollie-connect", "Bo", at)).toBeNull();
    // A seeded connection can be disconnected too, and stays so.
    const a = createStoreProviderConnectionRepository(createJsonFileStore(dir), "fundraiser-a");
    await a.disconnect("stripe-connect", "Alex", at);
    expect(isConnected(await a.get())).toBe(false);
  });

  it("keeps several accounts, a wallet and off-ramps connected; one money account is the main one", async () => {
    const repo = createStoreProviderConnectionRepository(createJsonFileStore(dir), "fundraiser-e");
    expect(connectedProviders(await repo.get(), "wallet")).toEqual([]);
    for (const id of ["mollie-connect", "hercle", "kotani-pay"]) await repo.connect(id, "Eva", at);
    const c = await repo.get();
    expect(connectedProviders(c, "account").map((p) => p.id)).toEqual(["stripe-connect", "mollie-connect"]);
    expect(connectedProviders(c, "wallet").map((p) => p.id)).toEqual(["hercle"]); // one provider, both roles
    expect(connectedProviders(c, "offramp").map((p) => p.id)).toEqual(["kotani-pay", "hercle"]);
    expect(await repo.setMain("hercle")).toBe(false); // not a money account
    expect(await repo.setMain("mollie-connect")).toBe(true);
    expect(mainAccount(await repo.get())?.id).toBe("mollie-connect");
    await repo.disconnect("mollie-connect", "Eva", at);
    expect(mainAccount(await repo.get())?.id).toBe("stripe-connect"); // the other one takes over
  });

  it("reads a connection stored before several were possible", async () => {
    const store = createJsonFileStore(dir);
    const old = { state: "connected", providerId: "mollie-connect", accountRef: "acct_sim_fundraiser-b", connectedAt: at.toISOString(), connectedBy: "Bo" };
    await store.set("provider-connection-fundraiser-b", { connection: old });
    const repo = createStoreProviderConnectionRepository(store, "fundraiser-b");
    expect(await repo.get()).toEqual({ list: [old], mainAccountId: "mollie-connect" });
    await repo.connect("stripe-connect", "Bo", at);
    expect(firstAccountId(await repo.get())).toBe("mollie-connect");
  });

  it("describes every provider and serves each off-ramp country somewhere", () => {
    for (const p of ENABLED_PROVIDERS) {
      expect(en.Providers.about).toHaveProperty([p.id]);
      if (p.roles.includes("offramp")) expect(p.countries!.length * p.destinations!.length).toBeGreaterThan(0);
    }
    expect(OFFRAMP_COUNTRIES).toEqual(expect.arrayContaining(["KE", "UG", "UA"]));
    expect(OFFRAMP_COUNTRIES).not.toContain("MD");
  });

  it("refuses new runs and pay-outs while disconnected; only admins with approved accounts connect", async () => {
    const runs = await readFile(path.join(__dirname, "../payout-runs/actions.ts"), "utf8");
    expect(runs.match(/isProviderConnected\(staff\.fundraiserId\)/g)).toHaveLength(2);
    const connect = await readFile(path.join(__dirname, "connect-actions.ts"), "utf8");
    expect(connect.match(/requireStaff\((locale|await getLocale\(\)), PATH, "manage_payment_settings"\)/g)).toHaveLength(4);
    expect(connect).toMatch(/if \(!enabledProvider\(providerId\)\)/);
    expect(connect).toMatch(/if \(!\(await isAccountActive\(staff\.fundraiserId\)\)\)/);
    // Donations and top-ups need the main account to land in.
    for (const file of ["../donations/actions.ts", "../pot/actions.ts"]) expect(await readFile(path.join(__dirname, file), "utf8")).toMatch(/if \(!account\) return .*not_connected/);
    expect(en.Runs.refusals.not_connected).toMatch(/payment account/);
    expect(en.Runs.notices.not_connected).toMatch(/payment account/);
  });
});
