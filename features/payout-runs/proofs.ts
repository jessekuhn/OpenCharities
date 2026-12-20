import type { Payout } from "./run";

/**
 * US-27: how a payout's arrival is proven. The transfer report of the
 * (simulated) provider proves sending; arrival is proven by the recipient's
 * confirmation, an uploaded document or a sample check by phone. A payout paid
 * out 14 days ago or more without any arrival proof needs follow-up. Pure.
 */
export type ProofKind = "provider_report" | "recipient_confirmed" | "document" | "phone_sample";
export const ARRIVAL_PROOFS: readonly ProofKind[] = ["recipient_confirmed", "document", "phone_sample"];
export const FOLLOW_UP_DAYS = 14;

export interface PayoutDocument {
  id: string;
  name: string;
  type: "application/pdf" | "image/jpeg" | "image/png";
  size: number;
  sha256: string;
  uploadedAt: string;
  uploadedByName: string;
  /** US-29: "recipient" when the recipient organization uploaded it through its payout link. */
  uploadedBy?: "staff" | "recipient";
  /** US-29: shown to donors on the proof page; never for sensitive recipients. */
  shareable?: boolean;
}

/** US-29: at most this many documents per payout (the recipient upload is public). */
export const MAX_DOCUMENTS_PER_PAYOUT = 10;

/** US-11: what the call found. Phone checks recorded before US-11 have no outcome and count as "received". */
export const CALL_OUTCOMES = ["received", "not_received", "not_reached"] as const;
export type CallOutcome = (typeof CALL_OUTCOMES)[number];

export interface PhoneCheck {
  at: string;
  byName: string;
  note: string;
  outcome?: CallOutcome;
}

/** US-11: only a call that reached the recipient and heard the money arrived proves arrival. */
export function callProvesArrival(c: PhoneCheck | undefined): boolean {
  return Boolean(c) && (c!.outcome ?? "received") === "received";
}

export function proofKinds(p: Payout): ProofKind[] {
  const kinds: ProofKind[] = [];
  if (p.state === "paid_out" || p.state === "confirmed") kinds.push("provider_report");
  if (p.state === "confirmed") kinds.push("recipient_confirmed");
  if (p.documents?.length) kinds.push("document");
  if (callProvesArrival(p.phoneCheck)) kinds.push("phone_sample");
  return kinds;
}

export function needsFollowUp(p: Payout, now: Date): boolean {
  if (!p.paidOutAt || (p.state !== "paid_out" && p.state !== "confirmed")) return false;
  if (proofKinds(p).some((k) => ARRIVAL_PROOFS.includes(k))) return false;
  return now.getTime() - new Date(p.paidOutAt).getTime() >= FOLLOW_UP_DAYS * 24 * 60 * 60 * 1000;
}

/** Days since pay-out, for the flag text. */
export function daysSince(iso: string, now: Date): number {
  return Math.floor((now.getTime() - new Date(iso).getTime()) / (24 * 60 * 60 * 1000));
}

export const MAX_DOCUMENT_BYTES = 5 * 1024 * 1024;

/** Accepts PDF, JPEG and PNG by their first bytes, not by the name the browser sends. */
export function sniffDocumentType(bytes: Uint8Array): PayoutDocument["type"] | null {
  const starts = (sig: number[]) => sig.every((b, i) => bytes[i] === b);
  if (starts([0x25, 0x50, 0x44, 0x46])) return "application/pdf";
  if (starts([0xff, 0xd8, 0xff])) return "image/jpeg";
  if (starts([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) return "image/png";
  return null;
}
