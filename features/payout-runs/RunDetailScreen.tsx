import { connection } from "next/server";
import { notFound } from "next/navigation";
import { getFormatter, getTranslations } from "next-intl/server";
import { Card } from "@/components/brand";
import { staffName } from "@/features/auth";
import { Link } from "@/i18n/routing";
import { getPayoutRunRepository } from "./get-repository";
import { PotSummary } from "./PotSummary";
import { runTotalCents } from "./run";

/** US-04: one run: every payout with reference, recipient ID, amount, route and state. */
export async function RunDetailScreen({ locale, fundraiserId, id }: { locale: string; fundraiserId: string; id: string }) {
  await connection();
  const t = await getTranslations({ locale, namespace: "Runs" });
  const format = await getFormatter({ locale });
  const run = await getPayoutRunRepository(fundraiserId).get(id);
  if (!run) notFound(); // also for another fundraiser's run (US-01)
  const euros = (cents: number) => format.number(cents / 100, { style: "currency", currency: "EUR" });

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
            at: format.dateTime(new Date(run.createdAt), { dateStyle: "medium", timeStyle: "short" }),
          })}
        </p>
      </section>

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
                  <td className="text-right tabular-nums">{euros(p.amountCents)}</td>
                  <td>{t(`routes.${p.route}`)}</td>
                  <td>
                    <span className="oc-badge" data-tone="info">
                      {t(`states.${p.state}`)}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>

      <Card accent="yellow" className="grid gap-3">
        <h2>{t("potTitle")}</h2>
        <PotSummary locale={locale} fundraiserId={fundraiserId} />
      </Card>
    </>
  );
}
