import type { PayoutRun } from "@/features/payout-runs/run";
import type { Recipient } from "@/features/recipients/recipient";

/** US-06: the steps of a first payout run, checked from the workspace's own data. Pure. */
export type StepId = "account" | "pot" | "recipients" | "plan" | "pay_out";
export interface Step {
  id: StepId;
  done: boolean;
  href: string;
}

export function firstRunSteps(input: { connected: boolean; balanceCents: number; recipients: readonly Recipient[]; runs: readonly PayoutRun[] }): Step[] {
  const latest = [...input.runs].sort((a, b) => b.createdAt.localeCompare(a.createdAt))[0];
  const paid = input.runs.some((r) => r.payouts.some((p) => p.state === "paid_out" || p.state === "confirmed"));
  return [
    { id: "account", done: input.connected, href: "/settings/payments" },
    { id: "pot", done: input.balanceCents > 0 || input.runs.length > 0, href: "/pot" },
    { id: "recipients", done: input.recipients.some((r) => r.status === "active" && Boolean(r.verifiedAt)), href: "/recipients" },
    { id: "plan", done: input.runs.length > 0, href: "/runs" },
    { id: "pay_out", done: paid, href: latest ? `/runs/${latest.id}` : "/runs" },
  ];
}
