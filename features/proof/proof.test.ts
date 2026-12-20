import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import type { Payout } from "@/features/payout-runs/run";
import { importRecipientsCsv } from "@/features/recipients/csv";
import { validateRecipient } from "@/features/recipients/recipient";
import { createJsonFileStore } from "@/lib/store/json-file-store";
import en from "@/messages/en.json";
import { createStoreProofLinkIndex } from "./links";
import { toProofPayout } from "./proof";

const IBAN_AT = "AT611904300234573201";

function payout(over: Partial<Payout> = {}): Payout {
  return {
    id: "p1",
    reference: "PO-0001",
    recipientId: "1a2b3c4d-0000-4000-8000-000000000000",
    recipientName: "Olena Shevchenko",
    amountCents: 50_000,
    route: "sepa-simulated",
    state: "paid_out",
    paidOutAt: "2026-12-19T10:00:00.000Z",
    ...over,
  };
}

describe("US-14 sensitive recipients in donor views and proof links", () => {
  it("shows only recipient ID and country for a sensitive recipient", () => {
    const view = toProofPayout(payout(), { name: "Olena Shevchenko", country: "UA", region: "Kharkiv", sensitive: true });
    expect(view).toMatchObject({ recipientId: "1a2b3c4d", country: "UA", sensitive: true });
    expect(JSON.stringify(view)).not.toMatch(/Olena|Shevchenko|Kharkiv/);
  });

  it("US-17: shows no personal data for any recipient, sensitive or not", () => {
    const view = toProofPayout(payout(), { name: "Jonas Berger", country: "AT", region: "Tyrol" });
    expect(view).toMatchObject({ recipientId: "1a2b3c4d", country: "AT", sensitive: false });
    expect(JSON.stringify(view)).not.toMatch(/Jonas|Berger|Tyrol|Olena/);
  });

  it("US-17: shows how each payout is proven", () => {
    expect(toProofPayout(payout(), { name: "X", country: "AT" })?.proofTypes).toEqual(["provider_report"]);
    const confirmed = payout({ state: "confirmed", confirmedAt: "2026-12-20T10:00:00.000Z", phoneCheck: { at: "", byName: "A", note: "", outcome: "received" } });
    expect(toProofPayout(confirmed, { name: "X", country: "AT" })?.proofTypes).toEqual(["provider_report", "recipient_confirmed", "phone_sample"]);
    for (const k of ["provider_report", "recipient_confirmed", "document", "phone_sample"]) expect(en.Proofs.kinds).toHaveProperty(k);
  });

  it("treats an unknown recipient as sensitive and leaves blocked payouts out", () => {
    expect(toProofPayout(payout(), undefined)).toMatchObject({ sensitive: true });
    expect(toProofPayout(payout({ state: "blocked" }), { name: "X", country: "AT" })).toBeNull();
  });

  it("never copies the payout's stored name, account or confirmation secrets", () => {
    const view = toProofPayout(payout({ confirmToken: "secret-token", confirmCode: "ABCDEF" }), { name: "Olena", country: "UA", sensitive: true });
    expect(Object.keys(view!).sort()).toEqual(
      ["amountCents", "confirmedAt", "country", "documents", "paidOutAt", "proofTypes", "recipientId", "reference", "sensitive", "state"].sort(),
    );
  });

  it("reads the sensitive flag from the form and the CSV", () => {
    const form = validateRecipient({ name: "A", country: "UA", method: "bank", iban: IBAN_AT, sensitive: "on" });
    expect(form.ok && form.recipient.sensitive).toBe(true);
    const plain = validateRecipient({ name: "A", country: "UA", method: "bank", iban: IBAN_AT, sensitive: "" });
    expect(plain.ok && "sensitive" in plain.recipient).toBe(false);
    const csv = importRecipientsCsv(`name,country,sensitive,method,iban\nA,UA,yes,bank,${IBAN_AT}\nB,AT,no,bank,${IBAN_AT}`);
    expect(csv.ok && csv.valid.map((v) => Boolean(v.recipient.sensitive))).toEqual([true, false]);
  });

  it("has a message for every state the proof page shows", () => {
    for (const s of ["planned", "paid_out", "confirmed"]) expect(en.Proof.states).toHaveProperty(s);
  });

  it("builds the public page only from the masked view", async () => {
    const screen = await readFile(path.join(__dirname, "ProofScreen.tsx"), "utf8");
    expect(screen).toContain("loadProof(token)");
    expect(screen).not.toMatch(/getRecipientRepository|getPayoutRunRepository|recipientName/);
  });

  it("US-17: the public page cannot trigger any action and opens without login", async () => {
    const screen = await readFile(path.join(__dirname, "ProofScreen.tsx"), "utf8");
    const page = await readFile(path.join(__dirname, "../../app/[locale]/proof/[token]/page.tsx"), "utf8");
    for (const src of [screen, page]) {
      expect(src).not.toMatch(/<form|<button|action=|use server|requireStaff|getCurrentStaff|actions"/);
    }
    expect(page).toContain("index: false");
  });
});

describe("US-14 proof links", () => {
  let dir: string;
  beforeEach(async () => {
    dir = await mkdtemp(path.join(tmpdir(), "oc-proof-"));
  });
  afterEach(async () => {
    await rm(dir, { recursive: true, force: true });
  });

  it("gives a run one unguessable link and finds the run from it", async () => {
    const index = createStoreProofLinkIndex(createJsonFileStore(dir));
    const ref = { fundraiserId: "fundraiser-a", runId: "run-1" };
    expect(await index.existing(ref)).toBeNull();
    const token = await index.linkFor(ref);
    expect(token).toMatch(/^[A-Za-z0-9_-]{22}$/);
    expect(await index.linkFor(ref)).toBe(token);
    expect(await index.byToken(token)).toEqual(ref);
    expect(await index.byToken("constructor")).toBeNull();
    expect(await index.byToken("wrong")).toBeNull();
  });
});
