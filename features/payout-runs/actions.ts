"use server";

import { revalidatePath } from "next/cache";
import { getLocale } from "next-intl/server";
import { requireStaff } from "@/features/auth";
import { getPotRepository } from "@/features/pot/get-repository";
import { balanceCents, parseEuroAmount } from "@/features/pot/ledger";
import { getRecipientRepository } from "@/features/recipients/get-repository";
import { getExceptionMarks, getRestrictionCheck } from "@/features/restrictions/get-repository";
import { loadAccounts } from "@/features/payment-settings/accounts";
import { assignAccounts } from "@/features/pot/accounts";
import { getProviderConnectionRepository, isProviderConnected } from "@/features/payment-settings/get-repository";
import { isAccountActive } from "@/features/review/get-repository";
import { redirect } from "@/i18n/routing";
import { getRefusedLiveKeyNames } from "@/lib/config";
import { getConfirmationIndex, getPayoutRunRepository } from "./get-repository";
import { getProofLinkIndex } from "@/features/proof/load";
import { checkPlan, completePlan, defaultPlan, routeRecipient } from "./route-plan";
import { choosePlans, routeFor, simulatedProviderOutcome } from "./run";
import type { CreateRunState } from "./state";

/**
 * US-04: one action plans all payouts. Takes the chosen recipients and an amount
 * each, checks the pot (balance minus what other runs reserved) and stores the run
 * with every payout "planned". Moves no money; refuses while a live key is set (US-18).
 */
export async function createRunAction(_previous: CreateRunState, formData: FormData): Promise<CreateRunState> {
  const locale = await getLocale();
  const staff = await requireStaff(locale, "/runs", "plan");
  const typed = formData.get("amount");
  const amount = typeof typed === "string" ? typed : "";
  // Sent back with every refusal, so the form keeps the user's selection.
  const recipientIds = [...new Set(formData.getAll("recipientId").filter((v): v is string => typeof v === "string"))];

  if (getRefusedLiveKeyNames().length > 0) return { status: "refused", problem: "not_test_mode", amount, recipientIds };
  // US-19: an inactive account cannot create a run.
  if (!(await isAccountActive(staff.fundraiserId))) return { status: "refused", problem: "account_inactive", amount, recipientIds };
  // US-22: without a connected payment account OC cannot instruct payouts.
  if (!(await isProviderConnected(staff.fundraiserId))) return { status: "refused", problem: "not_connected", amount, recipientIds };
  const parsed = parseEuroAmount(amount);
  if (!parsed.ok) return { status: "refused", problem: parsed.problem, amount, recipientIds };

  // Only active recipients of this fundraiser can be planned; anything else in the form is refused.
  const chosen = new Set(recipientIds);
  const active = await getRecipientRepository(staff.fundraiserId).list();
  const recipients = active.filter((r) => chosen.has(r.id));
  if (recipients.length !== chosen.size) return { status: "refused", problem: "recipient_unknown", amount, recipientIds };

  const balance = balanceCents(await getPotRepository(staff.fundraiserId).movements());
  // US-05: unverified or restricted recipients get a blocked payout with the reasons; the rest is planned.
  // US-30: a payout let through by an OC policy exception carries the exception's ID.
  const [check, marks] = await Promise.all([getRestrictionCheck(staff.fundraiserId), getExceptionMarks(staff.fundraiserId)]);
  const connections = await getProviderConnectionRepository(staff.fundraiserId).get();
  const planFor = (r: (typeof recipients)[number]) => defaultPlan(routeFor(r), routeRecipient(r), connections);
  const result = await getPayoutRunRepository(staff.fundraiserId).create(recipients, parsed.cents, balance, staff.accountId, new Date(), check, marks, planFor);
  if (!result.ok) return { status: "refused", problem: result.refusal.reason, amount, recipientIds, detail: result.refusal };

  revalidatePath("/[locale]/(cockpit)", "layout");
  return redirect({ href: `/runs/${result.run.id}`, locale });
}

/**
 * US-13: pays out a run (simulated). Each planned payout gets its confirmation
 * link and code (shown as a simulated SMS), and leaves the pot as a movement with
 * the payout's reference. Refused while a live key is set (US-18).
 */
export async function payOutRunAction(runId: string): Promise<void> {
  const locale = await getLocale();
  const staff = await requireStaff(locale, `/runs/${runId}`, "pay_out");
  const back = (notice: string) => redirect({ href: { pathname: `/runs/${runId}`, query: { notice } }, locale });
  if (getRefusedLiveKeyNames().length > 0) return back("not_test_mode");
  if (!(await isAccountActive(staff.fundraiserId))) return back("account_inactive");
  if (!(await isProviderConnected(staff.fundraiserId))) return back("not_connected");

  const runs = getPayoutRunRepository(staff.fundraiserId);
  let run = await runs.get(runId);
  if (!run) return redirect({ href: "/runs", locale });
  if (!run.payouts.some((p) => p.state === "planned")) return back("nothing_to_pay");

  // US-05: check every list again now; lists or verification may have changed since planning.
  const check = await getRestrictionCheck(staff.fundraiserId);
  const recipients = new Map((await getRecipientRepository(staff.fundraiserId).list({ includeArchived: true })).map((r) => [r.id, r]));
  // Only a route that works now is used: a provider may have been disconnected, or details changed, since planning.
  const { connections, balances, order } = await loadAccounts(staff.fundraiserId);
  const plans = new Map(
    run.payouts.flatMap((p) => {
      const recipient = recipients.get(p.recipientId);
      if (p.state !== "planned" || !recipient || check(recipient).length > 0) return []; // blocked below
      const details = routeRecipient(recipient);
      return [[p.id, checkPlan(completePlan(p, details, connections), details, connections)] as const];
    }),
  );
  if ([...plans.values()].some((c) => c.status !== "valid")) return back("route_not_ready");
  run = (await runs.updateRun(runId, (r) => choosePlans(r, new Map([...plans].map(([id, c]) => [id, c.status === "valid" ? c.plan : null]))).run)) ?? run;
  const planned = run.payouts.filter((p) => p.state === "planned");

  const blocksNow = new Map(
    planned.map((p) => {
      const recipient = recipients.get(p.recipientId);
      return [p.id, recipient ? check(recipient) : [{ source: "verification" as const, match: "", reason: "The recipient no longer exists." }]];
    }),
  );
  // US-20: the simulated provider may reject a transfer; failed payouts get no link and leave the pot untouched.
  // US-09: or accept it and never complete it ("stuck"): the money stays reserved in the pot.
  const failsNow = new Map(
    planned.flatMap((p) => {
      const recipient = recipients.get(p.recipientId);
      const failure = recipient && blocksNow.get(p.id)!.length === 0 ? simulatedProviderOutcome(recipient, p.route, p.destination) : null;
      return failure ? [[p.id, failure] as const] : [];
    }),
  );
  const payable = planned.filter((p) => blocksNow.get(p.id)!.length === 0 && !failsNow.has(p.id));

  // Each payout leaves the account staff chose, or the main one first. As on the run page, a payout the
  // provider then rejects counts here too, so the accounts are the ones staff saw before paying.
  const { assigned, short } = assignAccounts(planned.filter((p) => blocksNow.get(p.id)!.length === 0), balances, order);
  if (short.length > 0) return back("account_short");
  const accountOf = new Map(assigned.map((a) => [a.payment.reference, a.accountId]));

  const at = new Date();
  const secrets = await getConfirmationIndex().issue(payable.map((p) => ({ fundraiserId: staff.fundraiserId, runId, payoutId: p.id })));
  const { paid, blocked, failed, stuck } = await runs.payOut(runId, secrets, at, blocksNow, failsNow);
  if (paid.length > 0) await getPotRepository(staff.fundraiserId).addPayouts(paid.map((p) => ({ ...p, accountId: accountOf.get(p.reference) })), staff.accountId, at);
  // US-17: a paid-out run gets its public proof link at once, so staff and donors can share it.
  if (paid.length > 0) await getProofLinkIndex().linkFor({ fundraiserId: staff.fundraiserId, runId });

  revalidatePath("/[locale]/(cockpit)", "layout");
  if (blocked.length > 0) return back(paid.length > 0 ? "paid_out_some_blocked" : "all_blocked_now");
  if (failed.length > 0 || stuck.length > 0) return back(paid.length > 0 ? "paid_out_some_failed" : "all_failed");
  return back(paid.length > 0 ? "paid_out" : "nothing_to_pay");
}
