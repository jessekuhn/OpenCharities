import { formatMinor, formatRate, normalizeSettlement, settle, type Fee, type Settlement } from "./settlement";
import type { PayoutRoute, PayoutRun, PayoutState } from "./run";

/** US-10: closing report of one run. Pure; totals are sums of the lines, so they match to the cent. */
export type ProofType = "none" | "provider_report" | "provider_report_and_confirmation";

export interface ReportLine {
  payoutReference: string;
  recipientId: string;
  route: PayoutRoute;
  state: PayoutState;
  sentCents: number;
  feeCents: number;
  fees: Fee[];
  rate: number | null;
  rateDate: string | null;
  currency: Settlement["currency"] | null;
  landedMinor: number;
  proof: ProofType;
}

export interface RunReport {
  runReference: string;
  /** Final when every paid payout is confirmed by its recipient. */
  status: "not_paid_out" | "provisional" | "final";
  lines: ReportLine[];
  totals: { sentCents: number; feeCents: number; landed: Record<string, number> };
}

function proofFor(state: PayoutState): ProofType {
  if (state === "confirmed") return "provider_report_and_confirmation";
  if (state === "paid_out") return "provider_report";
  return "none";
}

export function buildRunReport(run: PayoutRun): RunReport {
  const lines = run.payouts.map((p): ReportLine => {
    const paid = p.state === "paid_out" || p.state === "confirmed";
    // Payouts paid before US-10 have no stored settlement: compute it with the same terms.
    const s = paid
      ? p.settlement
        ? normalizeSettlement(p.settlement, p.route, p.paidOutAt)
        : settle(p.route, p.amountCents, p.country ?? "", new Date(p.paidOutAt ?? run.createdAt))
      : null;
    return {
      payoutReference: p.reference,
      recipientId: p.recipientId.slice(0, 8),
      route: p.route,
      state: p.state,
      sentCents: s?.sentCents ?? 0,
      feeCents: s?.feeCents ?? 0,
      fees: s?.fees ?? [],
      rate: s?.rate ?? null,
      rateDate: s?.rateDate ?? null,
      currency: s?.currency ?? null,
      landedMinor: s?.landedMinor ?? 0,
      proof: proofFor(p.state),
    };
  });
  const paidLines = lines.filter((l) => l.currency);
  const landed: Record<string, number> = {};
  for (const l of paidLines) landed[l.currency!] = (landed[l.currency!] ?? 0) + l.landedMinor;
  return {
    runReference: run.reference,
    status: paidLines.length === 0 ? "not_paid_out" : paidLines.every((l) => l.state === "confirmed") ? "final" : "provisional",
    lines,
    totals: { sentCents: sum(lines.map((l) => l.sentCents)), feeCents: sum(lines.map((l) => l.feeCents)), landed },
  };
}

function sum(values: number[]): number {
  return values.reduce((a, b) => a + b, 0);
}

const money = (minor: number) => formatMinor(minor, "EUR");
const cell = (v: string) => (/[",\n]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v);

/** US-10: CSV export, machine-readable (dot decimals, ISO codes), one line per payout plus totals. */
export function reportCsv(report: RunReport): string {
  const header = ["run", "payout", "recipient_id", "route", "state", "sent_eur", "fee_eur", "fees", "rate", "rate_date", "landed_amount", "landed_currency", "proof"];
  const rows = report.lines.map((l) => [
    report.runReference,
    l.payoutReference,
    l.recipientId,
    l.route,
    l.state,
    money(l.sentCents),
    money(l.feeCents),
    l.fees.map((f) => `${f.kind}:${money(f.cents)}`).join(";"),
    l.rate === null ? "" : formatRate(l.rate),
    l.rateDate ?? "",
    l.currency ? formatMinor(l.landedMinor, l.currency) : "0.00",
    l.currency ?? "",
    l.proof,
  ]);
  // One TOTAL row per landed currency; sent and fee only on the first, so summing a column never double-counts.
  const totals = Object.entries(report.totals.landed).map(([currency, minor], i) => [
    report.runReference,
    "TOTAL",
    "",
    "",
    report.status,
    i === 0 ? money(report.totals.sentCents) : "",
    i === 0 ? money(report.totals.feeCents) : "",
    "",
    "",
    "",
    formatMinor(minor, currency),
    currency,
    "",
  ]);
  if (totals.length === 0) totals.push([report.runReference, "TOTAL", "", "", report.status, "0.00", "0.00", "", "", "", "0.00", "", ""]);
  return [header, ...rows, ...totals].map((r) => r.map(cell).join(",")).join("\n") + "\n";
}
