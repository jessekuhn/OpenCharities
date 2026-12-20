import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { unguardedFiles } from "@/features/auth/guard";
import en from "@/messages/en.json";
import { addDocument, recordPhoneCheck, simulateDaysPassing } from "./proof-changes";
import { needsFollowUp, proofKinds, sniffDocumentType, type PayoutDocument } from "./proofs";
import type { Payout, PayoutRun, PayoutState } from "./run";

const DAY = 24 * 60 * 60 * 1000;
const paidAt = new Date("2026-12-01T10:00:00Z");
const payout = (state: PayoutState, extra: Partial<Payout> = {}): Payout => ({
  id: "p1",
  reference: "PO-0001",
  recipientId: "r1",
  recipientName: "Hope Shelter",
  amountCents: 50_000,
  route: "sepa-simulated",
  state,
  ...(state === "paid_out" || state === "confirmed" ? { paidOutAt: paidAt.toISOString() } : {}),
  ...extra,
});
const run = (p: Payout): PayoutRun => ({ id: "run-1", reference: "RUN-0001", amountEachCents: 50_000, createdAt: paidAt.toISOString(), createdBy: "staff", payouts: [p] });
const doc: PayoutDocument = { id: "d1", name: "receipt.pdf", type: "application/pdf", size: 10, sha256: "ab", uploadedAt: paidAt.toISOString(), uploadedByName: "Ava" };

describe("US-27 proof types per payout", () => {
  it("shows every proof type a payout has", () => {
    expect(proofKinds(payout("planned"))).toEqual([]);
    expect(proofKinds(payout("paid_out"))).toEqual(["provider_report"]);
    expect(proofKinds(payout("confirmed", { documents: [doc], phoneCheck: { at: "x", byName: "Ava", note: "ok" } }))).toEqual([
      "provider_report",
      "recipient_confirmed",
      "document",
      "phone_sample",
    ]);
    for (const k of ["provider_report", "recipient_confirmed", "document", "phone_sample"]) expect(en.Proofs.kinds).toHaveProperty(k);
  });

  it("flags a payout without arrival proof 14 days after pay-out; the transfer report alone does not count", () => {
    const p = payout("paid_out");
    expect(needsFollowUp(p, new Date(paidAt.getTime() + 14 * DAY - 1))).toBe(false);
    expect(needsFollowUp(p, new Date(paidAt.getTime() + 14 * DAY))).toBe(true);
    const later = new Date(paidAt.getTime() + 20 * DAY);
    expect(needsFollowUp(payout("confirmed"), later)).toBe(false);
    expect(needsFollowUp(payout("paid_out", { documents: [doc] }), later)).toBe(false);
    expect(needsFollowUp(payout("paid_out", { phoneCheck: { at: "x", byName: "Ava", note: "ok" } }), later)).toBe(false);
    expect(needsFollowUp(payout("failed"), later)).toBe(false);
  });

  it("adds proof only to paid payouts, and a phone check only once", () => {
    expect(addDocument(run(payout("planned")), "p1", doc)).toBeNull();
    expect(addDocument(run(payout("paid_out")), "p1", doc)?.payouts[0].documents).toEqual([doc]);
    const once = recordPhoneCheck(run(payout("paid_out")), "p1", { at: "x", byName: "Ava", note: "ok" })!;
    expect(recordPhoneCheck(once, "p1", { at: "y", byName: "Bo", note: "again" })).toBeNull();
  });

  it("moves pay-out dates back in test mode so the flag can be seen", () => {
    const shifted = simulateDaysPassing(run(payout("paid_out")), 15)!;
    expect(shifted.simulatedDaysPassed).toBe(15);
    expect(needsFollowUp(shifted.payouts[0], new Date(paidAt.getTime() + DAY))).toBe(true);
    expect(simulateDaysPassing(run(payout("planned")), 15)).toBeNull();
  });

  it("accepts PDF, JPEG and PNG by content, not by name", () => {
    expect(sniffDocumentType(new TextEncoder().encode("%PDF-1.7"))).toBe("application/pdf");
    expect(sniffDocumentType(new Uint8Array([0xff, 0xd8, 0xff, 0xe0]))).toBe("image/jpeg");
    expect(sniffDocumentType(new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))).toBe("image/png");
    expect(sniffDocumentType(new TextEncoder().encode("<html>"))).toBeNull();
  });

  it("guards the proof actions and the document download", async () => {
    const actions = await readFile(path.join(__dirname, "proof-actions.ts"), "utf8");
    expect(actions.match(/requireStaff\(/g)).toHaveLength(3);
    expect(unguardedFiles([{ path: "app/[locale]/(cockpit)/runs/[id]/documents/[docId]/route.ts", content: "export async function GET() {}" }])).toHaveLength(1);
  });
});

describe("US-27 document files", () => {
  let dir: string;
  beforeEach(async () => {
    dir = await mkdtemp(path.join(tmpdir(), "oc-docs-"));
    vi.stubEnv("OC_DATA_DIR", dir);
  });
  afterEach(async () => {
    vi.unstubAllEnvs();
    await rm(dir, { recursive: true, force: true });
  });

  it("stores a document with its hash and refuses wrong types and sizes", async () => {
    const { storeDocument, readDocument } = await import("./documents");
    const bytes = new TextEncoder().encode("%PDF-1.7 test");
    const stored = await storeDocument("fundraiser-a", { name: "rec<e>ipt.pdf", bytes }, "Ava", paidAt);
    if (!stored.ok) throw new Error(stored.problem);
    expect(stored.doc).toMatchObject({ name: "rec_e_ipt.pdf", type: "application/pdf", size: bytes.length, uploadedByName: "Ava" });
    expect(stored.doc.sha256).toMatch(/^[0-9a-f]{64}$/);
    expect(new Uint8Array((await readDocument("fundraiser-a", stored.doc.id))!)).toEqual(bytes);
    expect(await readDocument("fundraiser-b", stored.doc.id)).toBeNull();
    expect(await readDocument("fundraiser-a", "../team.json")).toBeNull();
    expect(await storeDocument("fundraiser-a", { name: "x.html", bytes: new TextEncoder().encode("<html>") }, "Ava", paidAt)).toEqual({ ok: false, problem: "document_type" });
    expect(await storeDocument("fundraiser-a", { name: "big.pdf", bytes: new Uint8Array(5 * 1024 * 1024 + 1).fill(0x25) }, "Ava", paidAt)).toEqual({ ok: false, problem: "document_too_large" });
  });
});
