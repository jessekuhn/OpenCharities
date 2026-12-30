import { Ban, CircleCheck, MessageSquareText } from "lucide-react";
import { headers } from "next/headers";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { getFormatter, getTranslations } from "next-intl/server";
import { Button, Card } from "@/components/brand";
import { getStaffNames } from "@/features/auth";
import { createProofLinkAction } from "@/features/proof/actions";
import { getProofLinkIndex } from "@/features/proof/load";
import { BlockList } from "@/features/restrictions/BlockList";
import { countryName } from "@/features/recipients/recipient";
import { getRecipientRepository } from "@/features/recipients/get-repository";
import { Link } from "@/i18n/routing";
import { payOutRunAction } from "./actions";
import { ProofsCard } from "./ProofsCard";
import { needsFollowUp } from "./proofs";
import { QuoteTable } from "./QuoteTable";
import { getPayoutRunRepository } from "./get-repository";
import { PotSummary } from "./PotSummary";
import { AttentionCard } from "./AttentionCard";
import { availableRoutes, formatCode, routeOptions, runStatus, runTotalCents, stuckDays, type PayoutState } from "./run";
import { saveRoutesAction } from "./route-actions";
import { TransferStepsCard } from "./TransferStepsCard";

/** The route selects in the table and the button below it belong to one form, so one click saves them all. */
const ROUTES_FORM = "run-routes";

const STATE_TONE: Record<PayoutState, string> = { planned: "info", blocked: "risk", failed: "risk", stuck: "risk", paid_out: "warning", confirmed: "success" };
const NOTICES = ["paid_out", "paid_out_some_blocked", "all_blocked_now", "paid_out_some_failed", "all_failed", "nothing_to_pay", "not_test_mode", "account_inactive", "not_connected", "account_short",
  // US-27
  "document_added", "phone_recorded", "days_simulated", "document_missing", "document_too_large", "document_type", "phone_note_missing", "proof_not_possible",
  // US-29
  "document_shared", "document_hidden", "share_not_allowed",
  // US-26
  "route_changed", "routes_unchanged", "routes_some_refused", "route_not_available",
  // US-09
  "retried", "moved", "retry_insufficient", "retry_blocked", "retry_not_possible"] as const;
const GOOD_NOTICES: readonly string[] = ["paid_out", "paid_out_some_blocked", "paid_out_some_failed", "document_added", "phone_recorded", "days_simulated", "document_shared", "document_hidden", "route_changed", "retried", "moved"];

/**
 * US-04: one run: every payout with reference, recipient ID, amount, route and state.
 * US-13: pay the run out (simulated); each payout then shows the simulated SMS with
 * the recipient's confirmation link and code, and turns "confirmed" when they confirm.
 */
export async function RunDetailScreen({
  locale,
  fundraiserId,
  id,
  notice,
  canPayOut,
  canPlan,
}: {
  locale: string;
  fundraiserId: string;
  id: string;
  notice?: string;
  /** US-33: only approvers and administrators pay out. */
  canPayOut: boolean;
  /** US-14: staff who can plan create the donor proof link. */
  canPlan: boolean;
}) {
  await connection();
  const t = await getTranslations({ locale, namespace: "Runs" });
  const format = await getFormatter({ locale });
  const run = await getPayoutRunRepository(fundraiserId).get(id);
  if (!run) notFound(); // also for another fundraiser's run (US-01)
  const staffName = await getStaffNames(fundraiserId);
  const euros = (cents: number) => format.number(cents / 100, { style: "currency", currency: "EUR" });
  const when = (iso?: string) => (iso ? format.dateTime(new Date(iso), { dateStyle: "medium", timeStyle: "short" }) : "–");
  const h = await headers();
  const origin = `${h.get("x-forwarded-proto") ?? "http"}://${h.get("host") ?? "localhost:3001"}`;
  const planned = run.payouts.filter((p) => p.state === "planned").length;
  const status = runStatus(run);
  const blocked = run.payouts.filter((p) => p.state === "blocked").length;
  const shownNotice = NOTICES.find((n) => n === notice);
  const proofToken = await getProofLinkIndex().existing({ fundraiserId, runId: run.id });
  const now = new Date();
  const followUps = run.payouts.filter((p) => needsFollowUp(p, now));
  // US-29: files of sensitive (or no longer known) recipients are never shown to donors.
  const allRecipients = await getRecipientRepository(fundraiserId).list({ includeArchived: true });
  const shareableRecipients = new Set(allRecipients.filter((r) => !r.sensitive).map((r) => r.id));
  // US-26: the routes each planned payout may take, from its recipient's current details.
  const recipientOf = new Map(allRecipients.map((r) => [r.id, r]));
  const routesOf = new Map(allRecipients.map((r) => [r.id, availableRoutes(r)]));

  return (
    <>
      <section className="grid gap-3">
        <Link href="/runs" className="text-sm">
          {t("back")}
        </Link>
        <h1>{t("runTitle", { reference: run.reference })}</h1>
        <p className="oc-lead m-0">
          {t("runLead", {
            count: run.payouts.length,
            each: euros(run.amountEachCents),
            total: euros(runTotalCents(run)),
            by: staffName(run.createdBy),
            at: when(run.createdAt),
          })}
        </p>
        {run.payouts.some((p) => p.state === "paid_out" || p.state === "confirmed") ? (
          <p className="m-0">
            <Link href={`/runs/${run.id}/report`} data-testid="run-report-link">
              {t("reportLink")}
            </Link>
            {" · "}
            <Link href={`/runs/${run.id}/reconciliation`} data-testid="run-reconcile-link">
              {t("reconcileLink")}
            </Link>
          </p>
        ) : null}
        {blocked > 0 ? (
          <div role="status" className="oc-alert" data-tone="warning" data-testid="run-blocked">
            <Ban size={20} aria-hidden="true" className="oc-alert-icon" />
            <span>{t("blockedSummary", { count: blocked })}</span>
          </div>
        ) : null}
        {followUps.length > 0 ? (
          <div role="status" className="oc-alert" data-tone="warning" data-testid="run-follow-up">
            <Ban size={20} aria-hidden="true" className="oc-alert-icon" />
            <a href="#run-proofs-title">{t("followUpSummary", { count: followUps.length })}</a>
          </div>
        ) : null}
      </section>

      {shownNotice ? (
        <div role="status" className="oc-alert" data-tone={GOOD_NOTICES.includes(shownNotice) ? "success" : undefined} data-testid="run-notice">
          {GOOD_NOTICES.includes(shownNotice) ? <CircleCheck size={20} aria-hidden="true" className="oc-alert-icon" /> : <Ban size={20} aria-hidden="true" className="oc-alert-icon" />}
          <span>{t(`notices.${shownNotice}`)}</span>
        </div>
      ) : null}

      <Card accent="blue" className="grid gap-3" data-testid="run-pay-out">
        <h2>{t("payOutTitle")}</h2>
        {planned > 0 ? (
          <>
            <p className="m-0 text-sm">{t("quoteText")}</p>
            <QuoteTable locale={locale} payouts={run.payouts.filter((p) => p.state === "planned")} at={new Date()} />
          </>
        ) : null}
        {planned > 0 && !canPayOut ? (
          <p className="m-0 text-sm" data-testid="run-pay-out-not-allowed">
            {t("payOutNotAllowed", { count: planned })}
          </p>
        ) : planned > 0 ? (
          <form action={payOutRunAction.bind(null, run.id)} className="grid gap-3">
            <p className="m-0 text-sm">{t("payOutText", { count: planned, total: euros(planned * run.amountEachCents) })}</p>
            <div>
              <Button type="submit">{t("payOut", { count: planned })}</Button>
            </div>
          </form>
        ) : blocked === run.payouts.length ? (
          <p className="m-0 text-sm" data-testid="run-all-blocked">
            {t("allBlocked")}
          </p>
        ) : (
          <p className="m-0 text-sm" data-testid="run-confirmed-count">
            {status.kind === "sent" ? t("confirmedCount", { confirmed: status.confirmed, count: status.count }) : t("noneSent")}
          </p>
        )}
      </Card>

      <AttentionCard locale={locale} run={run} routesOf={routesOf} canPlan={canPlan} now={now} />

      <Card className="grid gap-4" data-testid="run-payouts">
        <h2>{t("payoutsTitle")}</h2>
        <div className="overflow-x-auto">
          <table className="oc-table">
            <thead>
              <tr>
                <th scope="col">{t("colReference")}</th>
                <th scope="col">{t("colRecipient")}</th>
                <th scope="col">{t("colRecipientId")}</th>
                <th scope="col" className="text-right">
                  {t("colAmount")}
                </th>
                <th scope="col">{t("colRoute")}</th>
                <th scope="col">{t("colState")}</th>
                <th scope="col">{t("colPaidOut")}</th>
                <th scope="col">{t("colConfirmed")}</th>
              </tr>
            </thead>
            <tbody>
              {run.payouts.map((p) => (
                <tr key={p.id}>
                  <td>
                    <code>{p.reference}</code>
                  </td>
                  <td>{p.recipientName}</td>
                  <td>
                    <code title={p.recipientId}>{p.recipientId.slice(0, 8)}</code>
                  </td>
                  <td className="text-right tabular-nums">{p.state === "blocked" || p.state === "failed" ? <s>{euros(p.amountCents)}</s> : euros(p.amountCents)}</td>
                  <td>
                    {p.state === "planned" && canPlan && (routesOf.get(p.recipientId)?.length ?? 0) > 1 ? (
                      <select form={ROUTES_FORM} name={`route:${p.id}`} defaultValue={p.route} key={p.route} aria-label={t("routeLabel", { reference: p.reference })} className="oc-input w-full max-w-72 font-normal" data-testid={`route-${p.reference}`}>
                        {routesOf.get(p.recipientId)!.map((r) => (
                          <option key={r} value={r}>
                            {t(`routes.${r}`)}
                          </option>
                        ))}
                      </select>
                    ) : (
                      t(`routes.${p.route}`)
                    )}
                    {p.state === "planned" && recipientOf.has(p.recipientId) && routeOptions(recipientOf.get(p.recipientId)!).some((o) => o.reason) ? (
                      <details className="mt-1 text-sm">
                        <summary className="oc-muted cursor-pointer">{t("routeReasonsTitle")}</summary>
                        <ul className="oc-muted m-0 grid gap-1 pl-5" data-testid={`route-reasons-${p.reference}`}>
                          {routeOptions(recipientOf.get(p.recipientId)!)
                            .filter((o) => o.reason)
                            .map((o) => (
                              <li key={o.route}>
                                {t(`routes.${o.route}`)}: {t(`routeReasons.${o.reason!}`, { country: countryName(recipientOf.get(p.recipientId)!.country) })}
                              </li>
                            ))}
                        </ul>
                      </details>
                    ) : null}
                  </td>
                  <td>
                    <span className="oc-badge" data-tone={STATE_TONE[p.state]} data-testid={`state-${p.reference}`}>
                      {t(`states.${p.state}`)}
                    </span>
                    {p.failure ? (
                      <span className="block text-sm" data-testid={`failure-${p.reference}`}>
                        {t(`failures.${p.failure.code}`)}
                      </span>
                    ) : null}
                    {p.state === "stuck" ? (
                      <span className="block text-sm" data-testid={`stuck-${p.reference}`}>
                        {t("stuckShort", { days: stuckDays(p, now, run.simulatedDaysPassed) })}
                      </span>
                    ) : null}
                    {p.attempts?.length ? (
                      <span className="oc-muted block text-sm">{t("attemptsShort", { count: p.attempts.length })}</span>
                    ) : null}
                    {p.blocks ? <BlockList blocks={p.blocks} testId={`blocks-${p.reference}`} /> : null}
                    {p.exceptionIds?.length ? (
                      <span className="oc-muted block text-sm" data-testid={`exception-${p.reference}`}>
                        {t(p.state === "blocked" ? "exceptionEnded" : "passedByException", { ids: p.exceptionIds.join(", ") })}
                      </span>
                    ) : null}
                  </td>
                  <td>{when(p.paidOutAt)}</td>
                  <td>{when(p.confirmedAt)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {canPlan && run.payouts.some((p) => p.state === "planned" && (routesOf.get(p.recipientId)?.length ?? 0) > 1) ? (
          <form id={ROUTES_FORM} action={saveRoutesAction.bind(null, run.id)} className="flex flex-wrap items-center gap-3" data-testid="save-routes">
            <Button type="submit" variant="secondary">
              {t("saveRoutes")}
            </Button>
            <span className="oc-muted text-sm">{t("saveRoutesHint")}</span>
          </form>
        ) : null}
      </Card>

      <TransferStepsCard locale={locale} payouts={run.payouts} />
      <ProofsCard
        locale={locale}
        run={run}
        canPayOut={canPayOut}
        now={now}
        sensitiveRecipients={new Set(run.payouts.map((p) => p.recipientId).filter((id) => !shareableRecipients.has(id)))}
      />

      {run.payouts.some((p) => p.confirmToken) ? (
        <Card accent="yellow" className="grid gap-3" data-testid="run-sms">
          <h2>{t("smsTitle")}</h2>
          <p className="m-0 text-sm">{t("smsText")}</p>
          <ul className="m-0 grid list-none gap-3 p-0">
            {run.payouts
              .filter((p) => p.confirmToken && p.confirmCode)
              .map((p) => {
                const link = `${origin}/${locale}/confirm/${p.confirmToken}`;
                return (
                  <li key={p.id} className="grid gap-1" data-testid={`sms-${p.reference}`}>
                    <strong className="flex items-center gap-2 text-sm">
                      <MessageSquareText size={16} aria-hidden="true" />
                      {t("smsTo", { name: p.recipientName, reference: p.reference })}
                    </strong>
                    <p className="oc-code m-0 text-sm">
                      {t("smsBody", { amount: euros(p.amountCents), reference: p.reference, code: formatCode(p.confirmCode!) })}{" "}
                      <a href={link}>{link}</a>
                    </p>
                  </li>
                );
              })}
          </ul>
          <p className="m-0 text-sm">
            {t("smsCodePage")} <a href={`${origin}/${locale}/confirm`}>{`${origin}/${locale}/confirm`}</a>
          </p>
        </Card>
      ) : null}

      <Card accent="mint" className="grid gap-3" data-testid="run-proof">
        <h2>{t("proofTitle")}</h2>
        <p className="m-0 text-sm">{t("proofText")}</p>
        {proofToken ? (
          <p className="m-0 text-sm">
            <a href={`${origin}/${locale}/proof/${proofToken}`} data-testid="proof-link">{`${origin}/${locale}/proof/${proofToken}`}</a>
          </p>
        ) : canPlan ? (
          <form action={createProofLinkAction.bind(null, run.id)}>
            <button type="submit" className="oc-btn" data-variant="secondary">
              {t("proofCreate")}
            </button>
          </form>
        ) : (
          <p className="oc-muted m-0 text-sm">{t("proofNone")}</p>
        )}
      </Card>

      <Card accent="yellow" className="grid gap-3">
        <h2>{t("potTitle")}</h2>
        <PotSummary locale={locale} fundraiserId={fundraiserId} />
      </Card>
    </>
  );
}
