import { connection } from "next/server";
import { getFormatter, getTranslations } from "next-intl/server";
import { Card } from "@/components/brand";
import { getRecipientRepository } from "@/features/recipients/get-repository";
import { countryName, maskAccount } from "@/features/recipients/recipient";
import { getRestrictionCheck } from "@/features/restrictions/get-repository";
import { Link } from "@/i18n/routing";
import { CreateRunForm } from "./CreateRunForm";
import { getPayoutRunRepository } from "./get-repository";
import { PotSummary } from "./PotSummary";
import { runTotalCents } from "./run";

/** US-04: plan a payout run from the pot and the recipient list; earlier runs below. */
export async function RunsScreen({ locale, fundraiserId }: { locale: string; fundraiserId: string }) {
  await connection();
  const t = await getTranslations({ locale, namespace: "Runs" });
  const format = await getFormatter({ locale });
  const [recipients, runs, check] = await Promise.all([
    getRecipientRepository(fundraiserId).list(),
    getPayoutRunRepository(fundraiserId).list(),
    getRestrictionCheck(fundraiserId),
  ]);
  const tr = await getTranslations({ locale, namespace: "Restrictions" });
  // US-05: say up front which payouts would be blocked, and by which list.
  const blockedBy = (r: (typeof recipients)[number]) => [...new Set(check(r).map((b) => tr(`sources.${b.source}`)))].join(", ");
  const euros = (cents: number) => format.number(cents / 100, { style: "currency", currency: "EUR" });

  return (
    <>
      <section className="grid gap-3">
        <h1>{t("title")}</h1>
        <p className="oc-lead m-0">{t("lead")}</p>
      </section>

      <div className="grid gap-6 lg:grid-cols-[1fr_2fr]">
        <Card accent="yellow" className="grid content-start gap-3">
          <h2>{t("potTitle")}</h2>
          <PotSummary locale={locale} fundraiserId={fundraiserId} />
        </Card>
        <Card accent="blue" className="grid content-start gap-3">
          <h2>{t("createTitle")}</h2>
          {recipients.length === 0 ? (
            <p className="m-0">
              {t("noRecipients")} <Link href="/recipients">{t("toRecipients")}</Link>
            </p>
          ) : (
            <CreateRunForm
              recipients={recipients.map((r) => ({
                id: r.id,
                name: r.name,
                detail: `${countryName(r.country)}${r.region ? ` (${r.region})` : ""}, ${maskAccount(r)}`,
                blockedBy: blockedBy(r),
              }))}
            />
          )}
        </Card>
      </div>

      <Card className="grid gap-4" data-testid="run-list">
        <h2>{t("listTitle")}</h2>
        {runs.length === 0 ? (
          <p className="oc-muted m-0">{t("noRuns")}</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="oc-table">
              <thead>
                <tr>
                  <th scope="col">{t("colRun")}</th>
                  <th scope="col">{t("colCreated")}</th>
                  <th scope="col">{t("colPayouts")}</th>
                  <th scope="col">{t("colStatus")}</th>
                  <th scope="col" className="text-right">
                    {t("colTotal")}
                  </th>
                </tr>
              </thead>
              <tbody>
                {runs.map((run) => (
                  <tr key={run.id}>
                    <td>
                      <Link href={`/runs/${run.id}`}>
                        <code>{run.reference}</code>
                      </Link>
                    </td>
                    <td>{format.dateTime(new Date(run.createdAt), { dateStyle: "medium", timeStyle: "short" })}</td>
                    <td>{t("payoutCount", { count: run.payouts.length })}</td>
                    <td>
                      {run.payouts.some((p) => p.state === "planned")
                        ? t("states.planned")
                        : run.payouts.every((p) => p.state === "blocked" || p.state === "failed")
                          ? t("states.blocked")
                          : t("confirmedCount", {
                            confirmed: run.payouts.filter((p) => p.state === "confirmed").length,
                            count: run.payouts.filter((p) => p.state !== "blocked" && p.state !== "failed").length,
                          })}
                      {/* US-09: failed or stuck payouts are flagged here too, so their money does not sit unseen. */}
                      {run.payouts.some((p) => p.state === "failed" || p.state === "stuck") ? (
                        <span className="oc-badge ml-2" data-tone="risk" data-testid={`attention-${run.reference}`}>
                          {t("attentionTitle", { count: run.payouts.filter((p) => p.state === "failed" || p.state === "stuck").length })}
                        </span>
                      ) : null}
                    </td>
                    <td className="text-right tabular-nums">{euros(runTotalCents(run))}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </>
  );
}
