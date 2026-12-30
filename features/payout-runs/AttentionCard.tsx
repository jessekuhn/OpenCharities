import { getFormatter, getTranslations } from "next-intl/server";
import { Button, Card } from "@/components/brand";
import { retryPayoutAction } from "./retry-actions";
import { getRouteText } from "./route-text";
import { pathKey, type RoutePlan } from "./route-plan";
import { stuckDays, type PayoutRun } from "./run";

/**
 * US-09: failed and stuck payouts of a run, each with its reason and, for staff who
 * plan, a retry on the same route or a move to another route. Both keep the reference.
 */
export async function AttentionCard({ locale, run, plansOf, canPlan, now }: { locale: string; run: PayoutRun; plansOf: Map<string, RoutePlan[]>; canPlan: boolean; now: Date }) {
  const items = run.payouts.filter((p) => p.state === "failed" || p.state === "stuck");
  if (items.length === 0) return null;
  const t = await getTranslations({ locale, namespace: "Runs" });
  const routeText = await getRouteText(locale);
  const format = await getFormatter({ locale });
  const when = (iso: string) => format.dateTime(new Date(iso), { dateStyle: "medium", timeStyle: "short" });
  const euros = (cents: number) => format.number(cents / 100, { style: "currency", currency: "EUR" });
  return (
    <Card accent="yellow" className="grid gap-4" data-testid="run-attention">
      <h2>{t("attentionTitle", { count: items.length })}</h2>
      <p className="m-0 text-sm">{t("attentionText")}</p>
      <ul className="m-0 grid list-none gap-4 p-0">
        {items.map((p) => {
          const plans = plansOf.get(p.recipientId) ?? [];
          // A payout stored before providers existed has only its route; the first plan on it is the same route.
          const here = plans.find((r) => pathKey(r) === pathKey(p)) ?? (p.walletId ? undefined : plans.find((r) => r.route === p.route));
          const others = plans.filter((r) => r !== here);
          return (
            <li key={p.id} className="grid gap-2 border-t pt-3" data-testid={`attention-${p.reference}`}>
              <strong>
                <code>{p.reference}</code> · {p.recipientName} · {euros(p.amountCents)} · {t(`routes.${p.route}`)}
              </strong>
              <span data-testid={`reason-${p.reference}`}>
                {p.state === "failed" && p.failure
                  ? t("failedReason", { reason: t(`failures.${p.failure.code}`), at: when(p.failure.at) })
                  : t("stuckReason", { at: when(p.stuckAt ?? run.createdAt), days: stuckDays(p, now, run.simulatedDaysPassed) })}
              </span>
              {p.attempts?.length ? (
                <ul className="oc-muted m-0 grid gap-1 pl-5 text-sm" data-testid={`attempts-${p.reference}`}>
                  {p.attempts.map((a) => (
                    <li key={a.retriedAt}>
                      {t(a.route === a.newRoute ? "attemptRetried" : "attemptMoved", {
                        outcome: t(`states.${a.outcome}`),
                        route: t(`routes.${a.route}`),
                        newRoute: t(`routes.${a.newRoute}`),
                        by: a.retriedByName,
                        at: when(a.retriedAt),
                      })}
                    </li>
                  ))}
                </ul>
              ) : null}
              {canPlan ? (
                <div className="flex flex-wrap items-end gap-3">
                  {here ? (
                    <form action={retryPayoutAction.bind(null, run.id, p.id)}>
                      <input type="hidden" name="route" value={pathKey(here)} />
                      <Button type="submit" aria-label={t("retryLabel", { reference: p.reference })}>
                        {t("retry")}
                      </Button>
                    </form>
                  ) : null}
                  {others.length > 0 ? (
                    <form action={retryPayoutAction.bind(null, run.id, p.id)} className="flex flex-wrap items-end gap-2">
                      <label htmlFor={`move-${p.reference}`} className="grid gap-1 text-sm font-semibold">
                        {t("moveLabel", { reference: p.reference })}
                        <select id={`move-${p.reference}`} name="route" className="oc-input font-normal">
                          {others.map((r) => (
                            <option key={pathKey(r)} value={pathKey(r)}>
                              {routeText(r)}
                            </option>
                          ))}
                        </select>
                      </label>
                      <Button type="submit" variant="secondary">
                        {t("move")}
                      </Button>
                    </form>
                  ) : (
                    <span className="oc-muted text-sm">{t("noOtherRoute")}</span>
                  )}
                </div>
              ) : null}
            </li>
          );
        })}
      </ul>
    </Card>
  );
}
