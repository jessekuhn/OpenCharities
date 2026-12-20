import { readFile } from "node:fs/promises";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { PUBLIC_ACTION_FILES } from "@/features/auth/guard";
import { addDocument, setShareable } from "@/features/payout-runs/proof-changes";
import { MAX_DOCUMENTS_PER_PAYOUT, type PayoutDocument } from "@/features/payout-runs/proofs";
import type { Payout, PayoutRun } from "@/features/payout-runs/run";
import { toProofPayout } from "@/features/proof/proof";
import en from "@/messages/en.json";

const doc = (id: string, extra: Partial<PayoutDocument> = {}): PayoutDocument => ({
  id,
  name: `${id}.pdf`,
  type: "application/pdf",
  size: 10,
  sha256: "ab",
  uploadedAt: "2026-12-20T10:00:00Z",
  uploadedByName: "Kampala Partner NGO",
  uploadedBy: "recipient",
  ...extra,
});
const payout = (documents: PayoutDocument[] = []): Payout => ({
  id: "p1",
  reference: "PO-0001",
  recipientId: "r1-uuid",
  recipientName: "Kampala Partner NGO",
  amountCents: 50_000,
  route: "swift-simulated",
  state: "paid_out",
  paidOutAt: "2026-12-19T10:00:00Z",
  documents,
});
const run = (p: Payout): PayoutRun => ({ id: "run-1", reference: "RUN-0001", amountEachCents: 50_000, createdAt: "x", createdBy: "staff", payouts: [p] });

describe("US-29 recipient uploads", () => {
  it("links a document to the payout with uploader, time and fingerprint, at most 10 per payout", () => {
    const added = addDocument(run(payout()), "p1", doc("d1"))!;
    expect(added.payouts[0].documents).toEqual([doc("d1")]);
    const full = run(payout(Array.from({ length: MAX_DOCUMENTS_PER_PAYOUT }, (_, i) => doc(`d${i}`))));
    expect(addDocument(full, "p1", doc("extra"))).toBeNull();
  });

  it("keeps documents hidden from donors unless marked shareable", () => {
    const recipient = { name: "Kampala Partner NGO", country: "UG" };
    expect(toProofPayout(payout([doc("d1"), doc("d2", { shareable: true })]), recipient)!.documents).toEqual([
      { id: "d2", name: "d2.pdf", uploadedAt: "2026-12-20T10:00:00Z" },
    ]);
  });

  it("never shares files of a sensitive recipient", () => {
    const p = payout([doc("d1", { shareable: true })]);
    expect(toProofPayout(p, { name: "x", country: "UG", sensitive: true })!.documents).toEqual([]);
    expect(toProofPayout(p, undefined)!.documents).toEqual([]);
    expect(setShareable(run(payout([doc("d1")])), "p1", "d1", true, true)).toBeNull();
    expect(setShareable(run(payout([doc("d1")])), "p1", "d1", true, false)!.payouts[0].documents![0].shareable).toBe(true);
    expect(setShareable(run(payout([doc("d1", { shareable: true })])), "p1", "d1", false, true)!.payouts[0].documents![0].shareable).toBe(false);
  });

  it("uploads through the secret payout link only, with the same checks as staff uploads", async () => {
    expect(PUBLIC_ACTION_FILES).toContain("features/confirm-receipt/upload-actions.ts");
    const action = await readFile(path.join(__dirname, "upload-actions.ts"), "utf8");
    expect(action).toMatch(/p\.confirmToken === token/);
    expect(action).toMatch(/&& !sensitive/);
    expect(action).toMatch(/storeDocument\(/);
    for (const k of ["uploaded", "document_missing", "document_too_large", "document_type", "too_many", "not_found"]) expect(en.Confirm.uploadNotices).toHaveProperty(k);
  });
});
