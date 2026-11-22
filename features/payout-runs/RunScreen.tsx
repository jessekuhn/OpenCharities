import { getTranslations } from "next-intl/server";
import { Badge, Card } from "@/components/brand";
import { SubmitButton } from "@/components/forms/SubmitButton";
import { getCurrentUser, hasRole, LoginWall } from "@/features/access";
import { localNow, PUBLISHED_RULES } from "@/features/payout-planner";
import { Link } from "@/i18n/routing";
import { executeRunAction } from "./actions";
import { day, money, STATE_TONE, timestamp } from "./format";
import { getRunStore } from "./get-store";

export interface RunQuery {
  sent?: string;
  failed?: string;
  waiting?: string;
}

/** One saved run: the plan grouped by channel, each payout's state, and the execute controls. Planners only. */
export async function RunScreen({ locale, runId, query }: { locale: string; runId: string; query: RunQuery }) {
  const t = await getTranslations({ locale, namespace: "Runs" });
  const p = await getTranslations({ locale, namespace: "Planner" });
  const pending = await getTranslations({ locale, namespace: "Pending" });
  const user = await getCurrentUser();
  if (!hasRole(user, "planner")) {
    return (
      <div className="grid gap-8">
        <LoginWall locale={locale} next={`/runs/${runId}`} signedIn={Boolean(user)} />
      </div>
    );
  }

  const store = getRunStore();
  const run = await store.getRun(runId);
  if (!run) {
    return (
      <div className="grid gap-6">
        <h1>{t("notFoundTitle")}</h1>
        <p className="m-0">{t("notFoundText", { id: runId })}</p>
      </div>
    );
  }

  const payouts = await store.listPayouts({ runId });
  const balance = await store.potBalanceCents(run.ngoId);
  const today = localNow(new Date(), PUBLISHED_RULES.timeZone).date;
  const planned = payouts.filter((x) => x.state === "planned");
  const dueCount = planned.filter((x) => x.scheduledDate <= today).length;
  const laterCount = planned.length - dueCount;
  const capLabel = money(PUBLISHED_RULES.dailyCapCents, locale);

  return (
    <div className="grid gap-8">

      <section className="grid gap-2">
        <p className="oc-eyebrow m-0">{t("eyebrow")}</p>
        <h1>{t("title", { id: run.id })}</h1>
        <p className="m-0">{t("source", { ngo: `${run.ngoId} · ${run.ngoName}` })}</p>
        <p className="oc-muted m-0">
          {t("created", { by: run.createdBy, at: timestamp(run.createdAt, locale, PUBLISHED_RULES.timeZone) })}
        </p>
      </section>

      {query.sent !== undefined ? (
        <Card accent="mint" role="status">
          {t("executed", { sent: Number(query.sent), failed: Number(query.failed ?? 0), waiting: Number(query.waiting ?? 0) })}
        </Card>
      ) : null}

      <Card accent="lavender" className="grid gap-2">
        <ul className="m-0 grid gap-1 pl-5">
          <li>{t("total", { amount: money(run.totalCents, locale) })}</li>
          <li>{t("balanceBefore", { amount: money(run.potBalanceBeforeCents, locale) })}</li>
          <li>{t("balanceNow", { amount: money(balance, locale) })}</li>
          <li>{p("planDays", { count: run.days.length, deferred: run.deferredCount })}</li>
        </ul>
      </Card>

      {planned.length > 0 ? (
        <Card className="grid gap-3">
          <h2>{t("executeTitle")}</h2>
          <p className="m-0">{t("executeText", { due: dueCount, later: laterCount })}</p>
          <div className="flex flex-wrap gap-4">
            <form action={executeRunAction}>
              <input type="hidden" name="locale" value={locale} />
              <input type="hidden" name="runId" value={run.id} />
              <input type="hidden" name="scope" value="due" />
              <SubmitButton disabled={dueCount === 0} pendingLabel={pending("sending")}>
                {t("executeDue", { count: dueCount })}
              </SubmitButton>
            </form>
            {laterCount > 0 ? (
              <form action={executeRunAction}>
                <input type="hidden" name="locale" value={locale} />
                <input type="hidden" name="runId" value={run.id} />
                <input type="hidden" name="scope" value="all" />
                <SubmitButton variant="secondary" pendingLabel={pending("sending")}>
                  {t("executeAll", { count: planned.length })}
                </SubmitButton>
              </form>
            ) : null}
          </div>
          {laterCount > 0 ? <p className="oc-muted m-0">{t("executeAllNote")}</p> : null}
        </Card>
      ) : null}

      {run.channels.map((channel) => {
        const inGroup = payouts.filter((x) => x.cashOutChannel === channel);
        return (
          <Card key={channel} accent="blue" className="grid gap-3">
            <h3>
              {p(`channel.${channel}`)} · {money(inGroup.reduce((s, x) => s + x.amountCents, 0), locale)}
            </h3>
            <div className="overflow-x-auto">
              <table className="w-full text-left">
                <thead>
                  <tr>
                    <th className="py-1 pr-4">{p("colReference")}</th>
                    <th className="py-1 pr-4">{p("colRecipient")}</th>
                    <th className="py-1 pr-4">{p("colAmount")}</th>
                    <th className="py-1 pr-4">{p("colDate")}</th>
                    <th className="py-1 pr-4">{p("colState")}</th>
                    <th className="py-1 pr-4">{p("colNote")}</th>
                  </tr>
                </thead>
                <tbody>
                  {inGroup.map((x) => (
                    <tr key={x.reference}>
                      <td className="py-1 pr-4">
                        <Link href={`/payouts/${x.reference}`}>{x.reference}</Link>
                      </td>
                      <td className="py-1 pr-4">{x.recipientId}</td>
                      <td className="py-1 pr-4">{money(x.amountCents, locale)}</td>
                      <td className="py-1 pr-4">{day(x.scheduledDate, locale)}</td>
                      <td className="py-1 pr-4">
                        <Badge tone={STATE_TONE[x.state]}>{p(`state.${x.state}`)}</Badge>
                      </td>
                      <td className="py-1 pr-4">
                        {x.failureReason ??
                          (x.deferredBy
                            ? p(`reason.${x.deferredBy}`, { cap: capLabel, time: PUBLISHED_RULES.cutOffTime })
                            : p("reason.none"))}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Card>
        );
      })}
    </div>
  );
}

/** All saved runs, newest first. Planners only. */
export async function RunsListScreen({ locale }: { locale: string }) {
  const t = await getTranslations({ locale, namespace: "Runs" });
  const user = await getCurrentUser();
  if (!hasRole(user, "planner")) {
    return (
      <div className="grid gap-8">
        <LoginWall locale={locale} next="/runs" signedIn={Boolean(user)} />
      </div>
    );
  }
  const runs = await getRunStore().listRuns();
  return (
    <div className="grid gap-6">
      <h1>{t("listTitle")}</h1>
      {runs.length === 0 ? (
        <Card accent="lavender">
          {t("listEmpty")} <Link href="/planner">{t("listPlanLink")}</Link>
        </Card>
      ) : (
        <Card className="overflow-x-auto">
          <table className="w-full text-left">
            <thead>
              <tr>
                <th className="py-1 pr-4">{t("colRun")}</th>
                <th className="py-1 pr-4">{t("colNgo")}</th>
                <th className="py-1 pr-4">{t("colCreated")}</th>
                <th className="py-1 pr-4">{t("colTotal")}</th>
                <th className="py-1 pr-4">{t("colPayouts")}</th>
              </tr>
            </thead>
            <tbody>
              {runs.map((run) => (
                <tr key={run.id}>
                  <td className="py-1 pr-4">
                    <Link href={`/runs/${run.id}`}>{run.id}</Link>
                  </td>
                  <td className="py-1 pr-4">{run.ngoId}</td>
                  <td className="py-1 pr-4">{timestamp(run.createdAt, locale, PUBLISHED_RULES.timeZone)}</td>
                  <td className="py-1 pr-4">{money(run.totalCents, locale)}</td>
                  <td className="py-1 pr-4">{run.payoutReferences.length}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </Card>
      )}
    </div>
  );
}
