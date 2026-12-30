import type { Payout } from "./run";
import { SIMULATED_RATES, type Settlement } from "./settlement";

/**
 * US-26: the steps of a stablecoin payout, each with its own reference and status.
 * Euros stay euros until pay-out: they are debited and converted only then, at the
 * stored (simulated) rate. Derived from the stored settlement, so the report and the
 * run page always show the same numbers. Every step is simulated (US-18).
 */
export type TransferStepKind = "eur_debited" | "converted_to_stablecoin" | "sent_to_wallet" | "sent_to_offramp" | "converted_to_local";
export interface TransferStep {
  kind: TransferStepKind;
  reference: string;
  status: "completed";
  simulated: true;
  amountMinor: number;
  currency: string;
  /** The provider that carries out this step, when one is stored. */
  providerId?: string;
  /** 1 EUR = rate / 10,000 units of the step's currency. */
  rate?: number;
  /** Fee of this step, in euro cents. */
  feeCents?: number;
  /** Simulated transaction ID on the test network. */
  txId?: string;
}

/** Deterministic 64-hex simulated transaction hash (not a real transaction). */
export function simulatedTxId(seed: string): string {
  let out = "";
  let h = 0x811c9dc5;
  for (let round = 0; out.length < 64; round++) {
    for (const c of `${seed}:${round}`) h = Math.imul(h ^ c.charCodeAt(0), 0x01000193) >>> 0;
    out += h.toString(16).padStart(8, "0");
  }
  return `0x${out.slice(0, 64)}`;
}

const usdc = (eurCents: number) => Math.floor((eurCents * SIMULATED_RATES.USDC * 2 + 10_000) / 20_000);

export function transferSteps(payout: Pick<Payout, "id" | "reference" | "route" | "walletId" | "offrampId" | "destination">, s: Settlement): TransferStep[] | null {
  const offramp = payout.route === "stablecoin-offramp-simulated";
  if (payout.route !== "wallet-testnet-simulated" && !offramp) return null;
  const fee = (kind: string) => s.fees.filter((f) => f.kind === kind).reduce((sum, f) => sum + f.cents, 0);
  const conversion = fee("conversion");
  const network = fee("network");
  const ref = (n: number) => `${payout.reference}-S${n}`;
  const base = { status: "completed" as const, simulated: true as const };
  const steps: TransferStep[] = [
    { ...base, kind: "eur_debited", reference: ref(1), amountMinor: s.sentCents, currency: "EUR" },
    { ...base, kind: "converted_to_stablecoin", ...(payout.walletId ? { providerId: payout.walletId } : {}), reference: ref(2), amountMinor: usdc(s.sentCents - conversion), currency: "USDC", rate: SIMULATED_RATES.USDC, feeCents: conversion },
    {
      ...base,
      kind: offramp ? "sent_to_offramp" : "sent_to_wallet",
      ...(offramp && payout.offrampId ? { providerId: payout.offrampId } : {}),
      reference: ref(3),
      amountMinor: offramp ? usdc(s.sentCents - conversion - network) : s.landedMinor,
      currency: "USDC",
      feeCents: network,
      txId: simulatedTxId(payout.id),
    },
  ];
  if (offramp) steps.push({ ...base, kind: "converted_to_local", ...(payout.offrampId ? { providerId: payout.offrampId } : {}), reference: ref(4), amountMinor: s.landedMinor, currency: s.currency, rate: s.rate, feeCents: fee("offramp") });
  return steps;
}
