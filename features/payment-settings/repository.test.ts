import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { createJsonFileStore } from "@/lib/store/json-file-store";
import { checkPaymentConfig, type AcceptedPaymentConfig } from "./check";
import { createStorePaymentConfigRepository } from "./repository";

describe("payment configuration repository", () => {
  let dir: string;

  beforeEach(async () => {
    dir = await mkdtemp(path.join(tmpdir(), "oc-payment-config-"));
  });
  afterEach(async () => {
    await rm(dir, { recursive: true, force: true });
  });

  it("starts with nothing saved", async () => {
    expect(await createStorePaymentConfigRepository(createJsonFileStore(dir)).get()).toBeNull();
  });

  it("stores an accepted configuration with its time, and never the full key", async () => {
    const result = checkPaymentConfig({ key: "sk_test_51SecretValue9876", mode: "test", network: "base-sepolia" });
    if (!result.ok) throw new Error("expected the test configuration to pass");

    const repo = createStorePaymentConfigRepository(createJsonFileStore(dir));
    await repo.save(result.config, new Date("2026-11-29T10:00:00Z"));

    expect(await createStorePaymentConfigRepository(createJsonFileStore(dir)).get()).toEqual({
      mode: "test",
      network: "base-sepolia",
      keyHint: "sk_test_…9876",
      savedAt: "2026-11-29T10:00:00.000Z",
    });
    const onDisk = await readFile(path.join(dir, "payment-config.json"), "utf8");
    expect(onDisk).not.toContain("SecretValue");
  });

  it("refuses to store anything that is not test mode", async () => {
    const repo = createStorePaymentConfigRepository(createJsonFileStore(dir));
    const live = { mode: "live", network: "simulated", keyHint: null } as unknown as AcceptedPaymentConfig;
    await expect(repo.save(live, new Date())).rejects.toThrow(/test-mode/);
    expect(await repo.get()).toBeNull();
  });
});
