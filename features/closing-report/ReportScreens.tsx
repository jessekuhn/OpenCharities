import { CircleCheck, FileText } from "lucide-react";
import { getTranslations } from "next-intl/server";
import { Card } from "@/components/brand";
import { getCurrentUser, hasRole, LoginWall } from "@/features/access";
import { Link } from "@/i18n/routing";
import { PUBLISHED_FEES, type FeeLine } from "./fees";
import { listReports, loadClosingReport } from "./load";

type T = Awaited<ReturnType<typeof getTranslations>>;

const money = (cents: number, locale: string) =>
  new Intl.NumberFormat(locale, { style: "currency", currency: "EUR" }).format(cents / 100);

const percent = (bps: number, locale: string) =>
  new Intl.NumberFormat(locale, { style: "percent", minimumFractionDigits: 2 }).format(bps / 10_000);

function lineLabel(line: FeeLine, t: T, ch: T, locale: string): string {
  switch (line.kind) {
    case "conversion":
      return t("line.conversion", { rate: percent(line.bps, locale) });
    case "network":
      return t("line.network", { channel: ch(`channel.${line.channel}`) });
    case "offRamp":
      return t("line.offRamp", { channel: ch(`channel.${line.channel}`), count: line.payouts, each: money(line.perPayoutCents, locale) });
    case "fxSpread":
      return t("line.fxSpread", { rate: percent(line.bps, locale) });
  }
}

/** Every report that can be opened: runs that sent money, and completed batches. Planners only. */
export async function ReportListScreen({ locale }: { locale: string }) {
  const t = await getTranslations({ locale, namespace: "Report" });
  const user = await getCurrentUser();
  if (!hasRole(user, "planner")) return <LoginWall locale={locale} next="/reports" signedIn={Boolean(user)} />;
  const items = await listReports();
  return (
    <div className="grid gap-8">
      <section className="grid gap-2">
        <h1>{t("listTitle")}</h1>
        <p className="oc-lead m-0">{t("listLead")}</p>
      </section>
      <div className="grid gap-4">
        {items.map((item) => (
          <Card key={item.id} accent={item.kind === "run" ? "mint" : "lavender"} className="flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-brand-lavender text-brand-purple">
                <FileText size={18} aria-hidden="true" />
              </span>
              <div className="grid leading-tight">
                <span className="text-lg font-bold">{money(item.leftCents, locale)}</span>
                <span className="text-sm text-brand-text-muted">
                  {item.id} · {item.ngoId} · {item.date} · {t(`kind.${item.kind}`)}
                </span>
              </div>
            </div>
            <Link href={`/reports/${item.id}`} className="oc-btn" data-variant="secondary">
              {t("open")}
            </Link>
          </Card>
        ))}
      </div>
    </div>
  );
}

/** One closing report: left, every fee and rate named, landed; the lines sum exactly. Planners only. */
export async function ClosingReportScreen({ locale, id }: { locale: string; id: string }) {
  const t = await getTranslations({ locale, namespace: "Report" });
  const ch = await getTranslations({ locale, namespace: "Planner" });
  const user = await getCurrentUser();
  if (!hasRole(user, "planner")) return <LoginWall locale={locale} next={`/reports/${id}`} signedIn={Boolean(user)} />;

  const report = await loadClosingReport(id);
  if (!report) {
    return (
      <div className="grid gap-4">
        <h1>{t("notFoundTitle")}</h1>
        <p className="m-0">{t("notFoundText", { id })}</p>
      </div>
    );
  }
  const sumsExactly = report.leftCents - report.lines.reduce((s, l) => s + l.amountCents, 0) === report.landedCents;
  const local = new Intl.NumberFormat(locale, { style: "currency", currency: report.localCurrency }).format(report.landedLocalMinor / 100);

  return (
    <div className="grid gap-8">
      <section className="grid gap-2">
        <p className="oc-eyebrow m-0">{t("eyebrow")}</p>
        <h1>{t("title", { id: report.id })}</h1>
        <p className="oc-lead m-0">{t("lead", { ngo: report.ngoId })}</p>
      </section>

      <section className="oc-on-purple grid gap-6 rounded-2xl bg-brand-purple p-6 text-brand-white md:p-8">
        <div className="grid gap-6 sm:grid-cols-3">
          <div className="grid gap-1">
            <span className="text-sm uppercase tracking-wide">{t("left")}</span>
            <span className="text-3xl font-bold">{money(report.leftCents, locale)}</span>
          </div>
          <div className="grid gap-1">
            <span className="text-sm uppercase tracking-wide">{t("fees")}</span>
            <span className="text-3xl font-bold">{money(report.feesCents, locale)}</span>
          </div>
          <div className="grid gap-1">
            <span className="text-sm uppercase tracking-wide">{t("landed")}</span>
            <span className="text-3xl font-bold">{money(report.landedCents, locale)}</span>
          </div>
        </div>
        <p className="m-0 text-sm">{t("heroNote", { share: percent(Math.round((report.landedCents / report.leftCents) * 10_000), locale) })}</p>
      </section>

      <Card className="grid gap-3">
        <h2>{t("linesTitle")}</h2>
        <table className="w-full text-left">
          <tbody>
            <tr className="border-b border-brand-border">
              <th scope="row" className="py-2 pr-4 font-semibold">
                {t("left")}
              </th>
              <td className="py-2 text-right font-semibold">{money(report.leftCents, locale)}</td>
            </tr>
            {report.lines.map((line, i) => (
              <tr key={`${line.kind}-${i}`}>
                <th scope="row" className="py-2 pr-4 font-normal">
                  {lineLabel(line, t, ch, locale)}
                </th>
                <td className="py-2 text-right">− {money(line.amountCents, locale)}</td>
              </tr>
            ))}
            <tr className="border-t border-brand-border">
              <th scope="row" className="py-2 pr-4 font-semibold">
                {t("landed")}
              </th>
              <td className="py-2 text-right font-semibold">{money(report.landedCents, locale)}</td>
            </tr>
            <tr>
              <th scope="row" className="py-2 pr-4 font-normal">
                {t("rateLine", { currency: report.localCurrency, rate: report.eurToLocal })}
              </th>
              <td className="py-2 text-right">{local}</td>
            </tr>
          </tbody>
        </table>
        {sumsExactly ? (
          <p className="m-0 flex items-center gap-2 text-sm">
            <CircleCheck size={16} aria-hidden="true" /> {t("sumCheck")}
          </p>
        ) : null}
        <p className="oc-muted m-0 text-sm">
          {t("assumptions", { network: money(PUBLISHED_FEES.networkFeeCentsPerBatch, locale) })}
        </p>
      </Card>
    </div>
  );
}
