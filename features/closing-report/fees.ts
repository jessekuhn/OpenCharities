import { PUBLISHED_FEES, type FeeSchedule } from "@/lib/fees";
import type { CashOutChannel } from "@/lib/oc-api";

export { PUBLISHED_FEES, type FeeSchedule };

export interface ChannelGroupInput {
  channel: CashOutChannel;
  payouts: number;
  cents: number;
}

export type FeeLine =
  | { kind: "conversion"; bps: number; amountCents: number }
  | { kind: "network"; channel: CashOutChannel; amountCents: number }
  | { kind: "offRamp"; channel: CashOutChannel; payouts: number; perPayoutCents: number; amountCents: number }
  | { kind: "fxSpread"; bps: number; amountCents: number };

export interface ClosingReport {
  id: string;
  ngoId: string;
  leftCents: number;
  lines: FeeLine[];
  feesCents: number;
  landedCents: number;
  /** What landed, converted at the simulated rate, in local minor units. */
  landedLocalMinor: number;
  localCurrency: string;
  eurToLocal: number;
}

const share = (cents: number, bps: number) => Math.round((cents * bps) / 10_000);

/**
 * One honest number end to end: what left the pot, every fee named with its
 * value, and what landed. All in integer cents, so left minus fees equals
 * landed exactly.
 */
export function buildClosingReport(
  input: { id: string; ngoId: string; groups: ChannelGroupInput[] },
  fees: FeeSchedule = PUBLISHED_FEES,
): ClosingReport {
  const leftCents = input.groups.reduce((sum, g) => sum + g.cents, 0);
  const lines: FeeLine[] = [{ kind: "conversion", bps: fees.conversionBps, amountCents: share(leftCents, fees.conversionBps) }];
  for (const g of input.groups) {
    lines.push({ kind: "network", channel: g.channel, amountCents: fees.networkFeeCentsPerBatch });
    const per = fees.offRampCentsPerPayout[g.channel];
    lines.push({ kind: "offRamp", channel: g.channel, payouts: g.payouts, perPayoutCents: per, amountCents: per * g.payouts });
  }
  lines.push({ kind: "fxSpread", bps: fees.fxSpreadBps, amountCents: share(leftCents, fees.fxSpreadBps) });
  const feesCents = lines.reduce((sum, l) => sum + l.amountCents, 0);
  const landedCents = leftCents - feesCents;
  return {
    id: input.id,
    ngoId: input.ngoId,
    leftCents,
    lines,
    feesCents,
    landedCents,
    landedLocalMinor: Math.round(landedCents * fees.eurToLocal),
    localCurrency: fees.localCurrency,
    eurToLocal: fees.eurToLocal,
  };
}
