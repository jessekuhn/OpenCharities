import { connection } from "next/server";
import { getFormatter, getTranslations } from "next-intl/server";
import { Card } from "@/components/brand";
import { Link } from "@/i18n/routing";
import { CsvDownload } from "./CsvDownload";
import { getPayoutRunRepository } from "./get-repository";
import { buildRunReport, reportCsv } from "./report";
import { formatRate, ROUTE_TERMS } from "./settlement";

/** US-10: closing report per run: sent, fee, rate, landed, route and proof per payout; exact totals; CSV. */
export async function RunReportScreen({ locale, fundraiserId, id }: { locale: string; fundraiserId: string; id: string }) {
  await connection();
  const t = await getTranslations({ locale, namespace: "Report" });
  const tr = await getTranslations({ locale, namespace: "Runs" });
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
  const money = (minor: number, currency: string) =>
    currency === "EUR" ? format.number(minor / 100, { style: "currency", currency: "EUR" }) : `${format.number(minor / 100, { minimumFractionDigits: 2, maximumFractionDigits: 2 })} ${currency}`;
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
                  <td className="text-right tabular-nums">{eur(l.feeCents)}</td>
                  <td className="text-right tabular-nums">{l.rate === null ? "–" : `${formatRate(l.rate)} EUR→${l.currency}`}</td>
                  <td className="text-right tabular-nums">{l.currency ? money(l.landedMinor, l.currency) : "–"}</td>
                  <td>{tr(`states.${l.state}`)}</td>
                  <td>{t(`proof.${l.proof}`)}</td>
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
          {t("leftPot", { amount: eur(report.totals.sentCents) })}{" "}
          {t("terms", {
            sepaFee: eur(ROUTE_TERMS["sepa-simulated"].flatFeeCents),
            walletRate: formatRate(ROUTE_TERMS["wallet-testnet-simulated"].rate),
          })}
        </p>
        <div>
          <CsvDownload csv={reportCsv(report)} filename={`${run.reference}-report.csv`} label={t("csv")} />
        </div>
      </Card>
    </>
  );
}
