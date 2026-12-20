import { connection } from "next/server";
import { getFormatter, getTranslations } from "next-intl/server";
import { Card } from "@/components/brand";
import { Link } from "@/i18n/routing";
import { CsvDownload } from "./CsvDownload";
import { TransferStepsCard } from "./TransferStepsCard";
import { getPayoutRunRepository } from "./get-repository";
import { buildRunReport, reportCsv } from "./report";
import { moneyIn } from "./money";
import { formatRate } from "./settlement";

/** US-10: closing report per run: sent, fee, rate, landed, route and proof per payout; exact totals; CSV. */
export async function RunReportScreen({ locale, fundraiserId, id }: { locale: string; fundraiserId: string; id: string }) {
  await connection();
  const t = await getTranslations({ locale, namespace: "Report" });
  const tr = await getTranslations({ locale, namespace: "Runs" });
  const tp = await getTranslations({ locale, namespace: "Proofs" });
  const format = await getFormatter({ locale });
  const run = await getPayoutRunRepository(fundraiserId).get(id);
  const back = (
    <Link href={`/runs/${id}`} className="text-sm">
      ← {t("back")}
    </Link>
  );
  if (!run) {
    return (
      <>
        <Link href="/runs" className="text-sm">
          ← {tr("back")}
        </Link>
        <p className="oc-lead m-0">{t("unknown")}</p>
      </>
    );
  }
  const report = buildRunReport(run);
  const money = (minor: number, currency: string) => moneyIn((v, o) => format.number(v, o), minor, currency);
  const eur = (cents: number) => money(cents, "EUR");

  return (
    <>
      {back}
      <section className="grid gap-3">
        <h1>{t("title", { reference: run.reference })}</h1>
        <p className="oc-lead m-0">{t("lead")}</p>
        <p className="m-0">
          <span className="oc-badge" data-tone={report.status === "final" ? "success" : "warning"} data-testid="report-status">
            {t(`status.${report.status}`)}
          </span>
        </p>
      </section>

      <Card className="grid gap-4">
        <div className="overflow-x-auto">
          <table className="oc-table" data-testid="report-lines">
            <thead>
              <tr>
                <th scope="col">{t("colPayout")}</th>
                <th scope="col">{t("colRecipient")}</th>
                <th scope="col">{t("colRoute")}</th>
                <th scope="col" className="text-right">{t("colSent")}</th>
                <th scope="col" className="text-right">{t("colFee")}</th>
                <th scope="col" className="text-right">{t("colRate")}</th>
                <th scope="col" className="text-right">{t("colLanded")}</th>
                <th scope="col">{t("colState")}</th>
                <th scope="col">{t("colProof")}</th>
              </tr>
            </thead>
            <tbody>
              {report.lines.map((l) => (
                <tr key={l.payoutReference} data-testid={`line-${l.payoutReference}`}>
                  <td>
                    <code>{l.payoutReference}</code>
                  </td>
                  <td>
                    <code>{l.recipientId}</code>
                  </td>
                  <td>{tr(`routes.${l.route}`)}</td>
                  <td className="text-right tabular-nums">{eur(l.sentCents)}</td>
                  <td className="text-right tabular-nums">
                    {eur(l.feeCents)}
                    {l.fees.length > 1
                      ? l.fees.map((f) => (
                          <span key={f.kind} className="oc-muted block text-sm">
                            {tr(`fees.${f.kind}`)}: {eur(f.cents)}
                          </span>
                        ))
                      : l.fees.map((f) => (
                          <span key={f.kind} className="oc-muted block text-sm">
                            {tr(`fees.${f.kind}`)}
                          </span>
                        ))}
                  </td>
                  <td className="text-right text-sm tabular-nums">
                    {l.rate === null ? (
                      "–"
                    ) : (
                      <>
                        {tr("rateLine", { rate: formatRate(l.rate), currency: l.currency ?? "" })}
                        {l.rateDate ? <span className="oc-muted block">{tr("simulatedRate", { date: format.dateTime(new Date(`${l.rateDate}T00:00:00Z`), { dateStyle: "medium", timeZone: "UTC" }) })}</span> : null}
                      </>
                    )}
                  </td>
                  <td className="text-right tabular-nums">{l.currency ? money(l.landedMinor, l.currency) : "–"}</td>
                  <td>{tr(`states.${l.state}`)}</td>
                  <td>{l.proof.length ? l.proof.map((k) => tp(`kinds.${k}`)).join(", ") : t("noProof")}</td>
                </tr>
              ))}
            </tbody>
            <tfoot>
              <tr data-testid="report-totals">
                <th scope="row" colSpan={3}>
                  {t("totals")}
                </th>
                <td className="text-right tabular-nums font-semibold">{eur(report.totals.sentCents)}</td>
                <td className="text-right tabular-nums font-semibold">{eur(report.totals.feeCents)}</td>
                <td />
                <td className="text-right tabular-nums font-semibold">
                  {Object.entries(report.totals.landed).map(([c, m]) => (
                    <span key={c} className="block">
                      {money(m, c)}
                    </span>
                  ))}
                </td>
                <td colSpan={2} />
              </tr>
            </tfoot>
          </table>
        </div>
        <p className="oc-muted m-0 text-sm">
          {t("leftPot", { amount: eur(report.totals.sentCents) })} {t("terms")}
        </p>
        <div>
          <CsvDownload csv={reportCsv(report)} filename={`${run.reference}-report.csv`} label={t("csv")} />
        </div>
      </Card>
      <TransferStepsCard locale={locale} payouts={run.payouts} />
    </>
  );
}
