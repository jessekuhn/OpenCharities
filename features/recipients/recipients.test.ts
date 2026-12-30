import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import en from "@/messages/en.json";
import { createJsonFileStore } from "@/lib/store/json-file-store";
import { importRecipientsCsv, parseCsv } from "./csv";
import { findDuplicates } from "./duplicates";
import { isValidIban, maskAccount, maskPayoutDetails, validateRecipient } from "./recipient";
import { createStoreRecipientRepository } from "./repository";

// Textbook test IBANs (published examples, not real accounts) and made-up wallet addresses.
const IBAN_AT = "AT611904300234573201";
const IBAN_DE = "DE89370400440532013000";
const WALLET = "0x52908400098527886E0F7030069857D2E4169EE7";

describe("US-03 recipient rules", () => {
  it("accepts a bank and a wallet recipient and cleans the input", () => {
    expect(validateRecipient({ name: "  Jonas  Berger ", country: "at", method: "Bank", iban: "at61 1904 3002 3457 3201" })).toEqual({
      ok: true,
      recipient: { name: "Jonas Berger", country: "AT", method: "bank", iban: IBAN_AT },
    });
    expect(validateRecipient({ name: "Amina", country: "KE", method: "wallet", walletAddress: WALLET }).ok).toBe(true);
  });
  it("keeps an IBAN, a wallet and a mobile number on one recipient; at least one is needed", () => {
    const base = { name: "Amina", country: "KE" };
    const all = validateRecipient({ ...base, iban: IBAN_AT, walletAddress: WALLET, mobileMoney: "+254 700 123 456" });
    expect(all.ok && all.recipient).toEqual({ ...base, method: "bank", iban: IBAN_AT, walletAddress: WALLET, mobileMoney: "+254700123456" });
    expect(all.ok && maskPayoutDetails(all.recipient)).toBe("AT61 …3201 · 0x52…9EE7 · +254 …3456");
    const mobile = validateRecipient({ ...base, mobileMoney: "+254700123456" });
    expect(mobile.ok && mobile.recipient.method).toBe("mobile");
    expect(validateRecipient(base)).toEqual({ ok: false, problems: ["details_missing"] });
    expect(validateRecipient({ ...base, iban: IBAN_AT, walletAddress: "0x1" })).toEqual({ ok: false, problems: ["wallet_invalid"] });
    // A second row with either account is a duplicate.
    expect(findDuplicates([{ row: 2, recipient: { ...base, name: "Other", method: "wallet", walletAddress: WALLET.toLowerCase() } }], all.ok ? [all.recipient] : [])).toEqual([{ row: 2, name: "Other", reason: "same_account" }]);
  });
  it("names every problem", () => {
    expect(validateRecipient({ name: "", country: "", method: "cash" })).toEqual({
      ok: false,
      problems: ["name_missing", "country_missing", "method_invalid"],
    });
    expect(validateRecipient({ name: "X", country: "XX", method: "bank", iban: "AT611904300234573202" })).toEqual({
      ok: false,
      problems: ["country_unknown", "iban_invalid"],
    });
    expect(validateRecipient({ name: "X", country: "KE", method: "wallet", walletAddress: "0x123" })).toEqual({ ok: false, problems: ["wallet_invalid"] });
  });
  it("checks the IBAN checksum and masks account details", () => {
    expect(isValidIban(IBAN_AT)).toBe(true);
    expect(isValidIban(IBAN_DE)).toBe(true);
    expect(isValidIban("DE89370400440532013001")).toBe(false);
    expect(maskAccount({ method: "bank", iban: IBAN_AT })).toBe("AT61 …3201");
    expect(maskAccount({ method: "wallet", walletAddress: WALLET })).toBe("0x52…9EE7");
  });
});

describe("US-03 CSV import", () => {
  it("given one row missing a country, imports the valid rows and lists the faulty one as 'Row 4: country is missing'", () => {
    const csv = [
      "name,country,method,iban,wallet_address",
      `Jonas Berger,AT,bank,${IBAN_AT},`,
      `Amina Yusuf,KE,wallet,,${WALLET}`,
      `Lena Vogel,,bank,${IBAN_DE},`,
      `"Hope, Inc.",DE,bank,${IBAN_DE},`,
    ].join("\r\n");
    const result = importRecipientsCsv(csv);
    if (!result.ok) throw new Error("expected the file to be read");
    expect(result.valid.map((v) => v.recipient.name)).toEqual(["Jonas Berger", "Amina Yusuf", "Hope, Inc."]);
    expect(result.errors).toEqual([{ row: 4, problems: ["country_missing"] }]);

    // The message the screen shows, built from the same message keys.
    const message = en.Recipients.csvRowError
      .replace("{row}", String(result.errors[0].row))
      .replace("{problems}", en.Recipients.rowProblems.country_missing);
    expect(message).toBe("Row 4: country is missing");
  });
  it("reads columns in any order, skips blank lines, and refuses files it cannot use", () => {
    const result = importRecipientsCsv(`${String.fromCharCode(0xfeff)}Method,Name,Country,Wallet Address\nwallet,Amina,KE,${WALLET}\n\n`);
    expect(result.ok && result.valid.length).toBe(1);
    expect(importRecipientsCsv("")).toEqual({ ok: false, problem: "csv_empty" });
    expect(importRecipientsCsv("name,method\nA,bank")).toEqual({ ok: false, problem: "csv_missing_columns", missingColumns: ["country"] });
    expect(importRecipientsCsv('name,country,method\n"open quote,AT,bank')).toEqual({ ok: false, problem: "csv_unreadable" });
    expect(parseCsv('a,"b ""q""",c')).toEqual([["a", 'b "q"', "c"]]);
  });
});

describe("US-03 recipient repository", () => {
  let dir: string;
  beforeEach(async () => {
    dir = await mkdtemp(path.join(tmpdir(), "oc-recipients-"));
  });
  afterEach(async () => {
    await rm(dir, { recursive: true, force: true });
  });
  const jonas = { name: "Jonas Berger", country: "AT", method: "bank" as const, iban: IBAN_AT };

  it("logs a change to bank or wallet details with who and when, masked; other edits are not logged", async () => {
    const repo = createStoreRecipientRepository(createJsonFileStore(dir), "fundraiser-a");
    const [added] = await repo.add([jonas], new Date("2026-12-01T09:00:00Z"));
    await repo.update(added.id, { ...jonas, name: "Jonas B." }, "staff-a", new Date("2026-12-02T09:00:00Z"));
    expect(await repo.changes()).toEqual([]);

    await repo.update(added.id, { name: "Jonas B.", country: "AT", method: "wallet", walletAddress: WALLET }, "staff-a", new Date("2026-12-03T10:30:00Z"));
    expect(await repo.changes(added.id)).toEqual([
      expect.objectContaining({ recipientName: "Jonas B.", from: "AT61 …3201", to: "0x52…9EE7", changedBy: "staff-a", changedAt: "2026-12-03T10:30:00.000Z" }),
    ]);
    const onDisk = await readFile(path.join(dir, "recipients-fundraiser-a.json"), "utf8");
    expect(onDisk.match(new RegExp(IBAN_AT, "g"))?.length).toBeUndefined(); // the old IBAN is gone; the log holds only the masked form
  });

  it("deletes a recipient without payouts and archives one with past payouts (gone from planning, kept for reports)", async () => {
    const repo = createStoreRecipientRepository(createJsonFileStore(dir), "fundraiser-a");
    const [a, b] = await repo.add([jonas, { ...jonas, name: "Paid Before" }], new Date());
    expect(await repo.remove(a.id, false, new Date())).toBe("deleted");
    expect(await repo.remove(b.id, true, new Date())).toBe("archived");
    expect(await repo.list()).toEqual([]);
    expect((await repo.list({ includeArchived: true })).map((r) => [r.name, r.status])).toEqual([["Paid Before", "archived"]]);
    expect(await repo.remove(b.id, true, new Date())).toBe("not_found");
    expect(await repo.update(b.id, jonas, "staff-a", new Date())).toBeNull();
  });

  it("keeps fundraiser B's recipients apart from A's (US-01)", async () => {
    const store = createJsonFileStore(dir);
    const [added] = await createStoreRecipientRepository(store, "fundraiser-a").add([jonas], new Date());
    const b = createStoreRecipientRepository(store, "fundraiser-b");
    expect(await b.list()).toEqual([]);
    expect(await b.get(added.id)).toBeNull();
    expect(await b.remove(added.id, false, new Date())).toBe("not_found");
  });
});

describe("US-03 duplicates on import", () => {
  const existing = [{ name: "Jonas Berger", country: "AT", method: "bank" as const, iban: IBAN_AT }];
  const row = (n: number, name: string, iban: string) => ({ row: n, recipient: { name, country: "AT", method: "bank" as const, iban } });

  it("names why a row looks like an existing recipient, or a row above it in the file", () => {
    expect(
      findDuplicates(
        [
          row(2, "jonas  berger", IBAN_AT),
          row(3, "J. Berger", IBAN_AT),
          row(4, "Jonas Berger", IBAN_DE),
          row(5, "Lena Vogel", "AT483200000012345864"),
          row(6, "Lena Vogel", "AT483200000012345864"),
          row(7, "New Person", "CH9300762011623852957"),
        ],
        existing,
      ),
    ).toEqual([
      { row: 2, name: "jonas  berger", reason: "same_name_and_account" },
      { row: 3, name: "J. Berger", reason: "same_account" },
      { row: 4, name: "Jonas Berger", reason: "same_name" },
      { row: 6, name: "Lena Vogel", reason: "repeated_in_file" },
    ]);
  });
  it("finds nothing in a file of new recipients", () => {
    expect(findDuplicates([row(2, "New Person", "CH9300762011623852957")], existing)).toEqual([]);
  });
});
