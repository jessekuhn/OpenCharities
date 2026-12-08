import { mkdtemp, readdir, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { createJsonFileStore, InvalidDocumentKeyError } from "./json-file-store";

describe("json file store", () => {
  let dir: string;

  beforeEach(async () => {
    dir = await mkdtemp(path.join(tmpdir(), "oc-store-"));
  });
  afterEach(async () => {
    await rm(dir, { recursive: true, force: true });
  });

  it("returns undefined for a document that was never written", async () => {
    expect(await createJsonFileStore(dir).get("missing")).toBeUndefined();
  });

  it("keeps a document across store instances (survives a server restart)", async () => {
    await createJsonFileStore(dir).set("pots", { balanceCents: 1000 });
    expect(await createJsonFileStore(dir).get("pots")).toEqual({ balanceCents: 1000 });
  });

  it("serializes concurrent updates so none is lost", async () => {
    const store = createJsonFileStore(dir);
    await Promise.all(
      Array.from({ length: 20 }, () => store.update<number>("counter", (n) => (n ?? 0) + 1)),
    );
    expect(await store.get("counter")).toBe(20);
  });

  it("leaves no temp files behind", async () => {
    const store = createJsonFileStore(dir);
    await store.set("a", 1);
    await store.set("a", 2);
    expect(await readdir(dir)).toEqual(["a.json"]);
  });

  it("refuses keys that could escape the data folder", async () => {
    const store = createJsonFileStore(dir);
    await expect(store.set("../evil", 1)).rejects.toThrow(InvalidDocumentKeyError);
    await expect(store.get("A")).rejects.toThrow(InvalidDocumentKeyError);
  });
});
