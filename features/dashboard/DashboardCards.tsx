import { connection } from "next/server";
import { getFormatter, getTranslations } from "next-intl/server";
import { Card } from "@/components/brand";
import { accountViews } from "@/features/payment-settings/accounts";
import { getProviderConnectionRepository } from "@/features/payment-settings/get-repository";
import { getPayoutRunRepository } from "@/features/payout-runs/get-repository";
import { runStatus } from "@/features/payout-runs/run";
import { getPotRepository } from "@/features/pot/get-repository";
import { Link } from "@/i18n/routing";
import { BarList, FlowChart } from "./charts";
import { buildDashboard, type Activity } from "./figures";

/** The overview after the first steps: what is in the pot, what is happening, what needs a look. */
export async function DashboardCards({ locale, fundraiserId }: { locale: string; fundraiserId: string }) {
  await connection();
  const [movements, runs, connections] = await Promise.all([getPotRepository(fundraiserId).movements(), getPayoutRunRepository(fundraiserId).list(), getProviderConnectionRepository(fundraiserId).get()]);
  if (movements.length === 0 && runs.length === 0) return null;
  const t = await getTranslations({ locale, namespace: "Dashboard" });
  const tr = await getTranslations({ locale, namespace: "Runs" });
  const format = await getFormatter({ locale });
  const euros = (cents: number) => format.number(cents / 100, { style: "currency", currency: "EUR" });
  const when = (iso: string) => format.dateTime(new Date(iso), { dateStyle: "medium", timeStyle: "short" });
  const shortDay = (day: string) => format.dateTime(new Date(`${day}T00:00:00Z`), { month: "short", day: "numeric", timeZone: "UTC" });
  const d = buildDashboard(movements, runs, new Date());
  const accounts = accountViews(connections, movements);
  const moved = d.flow.some((f) => f.inCents > 0 || f.outCents > 0);
  const activityText = (a: Activity) =>
    "name" in a
      ? t(`activity.${a.kind}`, { reference: a.reference, name: a.name, amount: euros(a.cents) })
      : "count" in a
        ? t(`activity.${a.kind}`, { reference: a.reference, amount: euros(a.cents), count: a.count })
        : t(`activity.${a.kind}`, { reference: a.reference, amount: euros(a.cents) });

  return (
    <div className="grid gap-6" data-testid="dashboard">
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Tile label={t("balance")} value={euros(d.balanceCents)} href="/pot" link={t("toPot")} testId="tile-balance" />
        <Tile label={t("available")} value={euros(d.availableCents)} href="/runs" link={t("toRuns")} testId="tile-available" />
        <Tile label={t("attention")} value={format.number(d.attention.length)} href={d.attention[0] ? `/runs/${d.attention[0].runId}` : "/runs"} link={d.attention.length > 0 ? t("toAttention") : t("nothingOpen")} testId="tile-attention" />
        <Tile label={t("openConfirmations")} value={format.number(d.openConfirmations)} href="/runs" link={d.openConfirmations > 0 ? t("toConfirmations") : t("nothingOpen")} testId="tile-confirmations" />
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <Card className="grid content-start gap-4">
          <h2>{t("stagesTitle")}</h2>
          <BarList
            testId="stages"
            rows={d.stages.map((s) => ({
              key: s.stage,
              label: t(`stages.${s.stage}`),
              detail: s.stage === "available" ? undefined : t("payouts", { count: s.payouts }),
              cents: s.cents,
              value: euros(s.cents),
            }))}
          />
          <h3 className="mt-2">{t("accountsTitle")}</h3>
          {accounts.length > 0 ? (
            <BarList
              testId="accounts"
              rows={accounts.map((a) => ({ key: a.id, label: a.name, detail: a.main ? t("mainAccount") : a.connected ? undefined : t("accountNotConnected"), cents: a.balanceCents, value: euros(a.balanceCents) }))}
            />
          ) : (
            <p className="oc-muted m-0 text-sm">{t("noAccounts")}</p>
          )}
        </Card>
        <Card className="grid content-start gap-3">
          <h2>{t("flowTitle")}</h2>
          {moved ? (
            <>
              <p className="m-0 flex flex-wrap gap-4 text-sm">
                <span className="oc-legend" data-series="in">
                  {t("in")}
                </span>
                <span className="oc-legend" data-series="out">
                  {t("out")}
                </span>
              </p>
              <FlowChart
                flow={d.flow}
                labels={{
                  title: t("flowTitle"),
                  axis: d.flow.filter((_, i) => i % 3 === 1).map((f) => ({ day: f.day, text: shortDay(f.day) })),
                  tip: (f) => t("flowTip", { day: shortDay(f.day), in: euros(f.inCents), out: euros(f.outCents) }),
                }}
              />
              <details className="text-sm">
                <summary className="cursor-pointer">{t("asTable")}</summary>
                <table className="oc-table">
                  <thead>
                    <tr>
                      <th scope="col">{t("day")}</th>
                      <th scope="col" className="text-right">{t("in")}</th>
                      <th scope="col" className="text-right">{t("out")}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {d.flow
                      .filter((f) => f.inCents > 0 || f.outCents > 0)
                      .map((f) => (
                        <tr key={f.day}>
                          <td>{shortDay(f.day)}</td>
                          <td className="text-right tabular-nums">{euros(f.inCents)}</td>
                          <td className="text-right tabular-nums">{euros(f.outCents)}</td>
                        </tr>
                      ))}
                  </tbody>
                </table>
              </details>
            </>
          ) : (
            <p className="oc-muted m-0 text-sm">{t("noFlow")}</p>
          )}
        </Card>
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <Card className="grid content-start gap-3">
          <h2>{t("activityTitle")}</h2>
          <ul className="m-0 grid list-none gap-3 p-0 text-sm" data-testid="activity">
            {d.activity.map((a) => (
              <li key={`${a.kind}-${a.reference}-${a.at}`} className="grid">
                {"runId" in a ? <Link href={`/runs/${a.runId}`}>{activityText(a)}</Link> : <Link href="/pot">{activityText(a)}</Link>}
                <span className="oc-muted">{when(a.at)}</span>
              </li>
            ))}
          </ul>
        </Card>
        <Card className="grid content-start gap-3">
          <h2>{t("runsTitle")}</h2>
          {runs.length === 0 ? (
            <p className="oc-muted m-0 text-sm">{t("noRuns")}</p>
          ) : (
            <ul className="m-0 grid list-none gap-3 p-0 text-sm" data-testid="latest-runs">
              {runs.slice(0, 5).map((r) => {
                const s = runStatus(r);
                return (
                  <li key={r.id} className="flex flex-wrap items-center justify-between gap-2">
                    <span>
                      <Link href={`/runs/${r.id}`}>{r.reference}</Link>
                      <span className="oc-muted"> · {t("payouts", { count: r.payouts.length })}</span>
                    </span>
                    <span className="oc-badge" data-tone={s.kind === "planned" ? "info" : s.kind === "none_sent" ? "risk" : s.confirmed === s.count ? "success" : "warning"}>
                      {s.kind === "sent" ? tr("confirmedCount", { confirmed: s.confirmed, count: s.count }) : tr(`states.${s.kind === "planned" ? "planned" : s.state}`)}
                    </span>
                  </li>
                );
              })}
            </ul>
          )}
        </Card>
      </div>
    </div>
  );
}

function Tile({ label, value, href, link, testId }: { label: string; value: string; href: string; link: string; testId: string }) {
  return (
    <Card flat className="grid content-start gap-1" data-testid={testId}>
      <span className="text-sm">{label}</span>
      <strong className="text-2xl">{value}</strong>
      <Link href={href} className="text-sm">
        {link}
      </Link>
    </Card>
  );
}
