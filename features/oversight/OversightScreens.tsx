import { connection } from "next/server";
import { getFormatter, getTranslations } from "next-intl/server";
import { Card } from "@/components/brand";
import { fundraiserName } from "@/features/auth";
import { runTotalCents } from "@/features/payout-runs/run";
import { BlockList } from "@/features/restrictions/BlockList";
import { Link } from "@/i18n/routing";
import { loadAllRuns, loadRun } from "./load";
import { summarize } from "./summary";

const runHref = (fundraiserId: string, runId: string) => `/oversight/${fundraiserId}/${runId}`;

/** US-20: runs, failed and blocked payouts across fundraisers, each linked to its record. */
export async function OversightScreen({ locale }: { locale: string }) {
  await connection();
  const t = await getTranslations({ locale, namespace: "Oversight" });
  const tr = await getTranslations({ locale, namespace: "Runs" });
  const format = await getFormatter({ locale });
  const euros = (cents: number) => format.number(cents / 100, { style: "currency", currency: "EUR" });
  const when = (iso: string) => format.dateTime(new Date(iso), { dateStyle: "medium", timeStyle: "short" });
  const { rows, total, problems, runs } = summarize(await loadAllRuns());
  const anchor = (fundraiserId: string, kind: string) => `#${kind}-${fundraiserId}`;

  return (
    <>
      <section className="grid gap-3">
        <h1>{t("title")}</h1>
        <p className="oc-lead m-0">{t("lead")}</p>
      </section>

      <Card className="grid gap-4" data-testid="oversight-summary">
        <h2>{t("summaryTitle")}</h2>
        <div className="overflow-x-auto">
          <table className="oc-table">
            <thead>
              <tr>
                <th scope="col">{t("colFundraiser")}</th>
                <th scope="col" className="text-right">{t("colRuns")}</th>
                <th scope="col" className="text-right">{t("colPayouts")}</th>
                <th scope="col" className="text-right">{t("colFailed")}</th>
                <th scope="col" className="text-right">{t("colStuck")}</th>
                <th scope="col" className="text-right">{t("colBlocked")}</th>
                <th scope="col" className="text-right">{t("colPaid")}</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.fundraiserId} data-testid={`row-${r.fundraiserId}`}>
                  <th scope="row">{fundraiserName(r.fundraiserId)}</th>
                  <td className="text-right tabular-nums">{r.runs > 0 ? <a href={anchor(r.fundraiserId, "runs")}>{r.runs}</a> : 0}</td>
                  <td className="text-right tabular-nums">{r.payouts}</td>
                  <td className="text-right tabular-nums">{r.failed > 0 ? <a href={anchor(r.fundraiserId, "problems")}>{r.failed}</a> : 0}</td>
                  <td className="text-right tabular-nums">{r.stuck > 0 ? <a href={anchor(r.fundraiserId, "problems")}>{r.stuck}</a> : 0}</td>
                  <td className="text-right tabular-nums">{r.blocked > 0 ? <a href={anchor(r.fundraiserId, "problems")}>{r.blocked}</a> : 0}</td>
                  <td className="text-right tabular-nums">{euros(r.paidCents)}</td>
                </tr>
              ))}
              <tr data-testid="row-total">
                <th scope="row">{t("total")}</th>
                <td className="text-right tabular-nums font-semibold">{total.runs}</td>
                <td className="text-right tabular-nums font-semibold">{total.payouts}</td>
                <td className="text-right tabular-nums font-semibold">{total.failed}</td>
                <td className="text-right tabular-nums font-semibold">{total.stuck}</td>
                <td className="text-right tabular-nums font-semibold">{total.blocked}</td>
                <td className="text-right tabular-nums font-semibold">{euros(total.paidCents)}</td>
              </tr>
            </tbody>
          </table>
        </div>
      </Card>

      <Card className="grid gap-4" data-testid="oversight-problems">
        <h2>{t("problemsTitle")}</h2>
        {problems.length === 0 ? (
          <p className="oc-muted m-0">{t("noProblems")}</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="oc-table">
              <thead>
                <tr>
                  <th scope="col">{t("colFundraiser")}</th>
                  <th scope="col">{t("colPayout")}</th>
                  <th scope="col">{t("colRecipient")}</th>
                  <th scope="col" className="text-right">{t("colAmount")}</th>
                  <th scope="col">{t("colState")}</th>
                  <th scope="col">{t("colReason")}</th>
                  <th scope="col">{t("colWhen")}</th>
                </tr>
              </thead>
              <tbody>
                {problems.map((p, i) => (
                  <tr
                    key={`${p.fundraiserId}-${p.payoutReference}`}
                    id={problems.findIndex((x) => x.fundraiserId === p.fundraiserId) === i ? `problems-${p.fundraiserId}` : undefined}
                    data-testid={`problem-${p.fundraiserId}-${p.payoutReference}`}
                  >
                    <td>{fundraiserName(p.fundraiserId)}</td>
                    <td>
                      <Link href={`${runHref(p.fundraiserId, p.runId)}#${p.payoutReference}`}>
                        <code>{p.payoutReference}</code> · {p.runReference}
                      </Link>
                    </td>
                    <td>
                      <code>{p.recipientId}</code>
                    </td>
                    <td className="text-right tabular-nums">{euros(p.amountCents)}</td>
                    <td>{tr(`states.${p.state}`)}</td>
                    <td>{p.state === "stuck" ? t("stuckReason") : p.failure ? tr(`failures.${p.failure}`) : p.blocks ? <BlockList blocks={p.blocks} /> : null}</td>
                    <td>{when(p.at)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      <Card className="grid gap-4" data-testid="oversight-runs">
        <h2>{t("runsTitle")}</h2>
        {runs.length === 0 ? (
          <p className="oc-muted m-0">{t("noRuns")}</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="oc-table">
              <thead>
                <tr>
                  <th scope="col">{t("colFundraiser")}</th>
                  <th scope="col">{t("colRun")}</th>
                  <th scope="col">{t("colCreated")}</th>
                  <th scope="col" className="text-right">{t("colPayouts")}</th>
                  <th scope="col" className="text-right">{t("colFailed")}</th>
                  <th scope="col" className="text-right">{t("colStuck")}</th>
                  <th scope="col" className="text-right">{t("colBlocked")}</th>
                </tr>
              </thead>
              <tbody>
                {runs.map((r, i) => (
                  <tr key={`${r.fundraiserId}-${r.runId}`} id={runs.findIndex((x) => x.fundraiserId === r.fundraiserId) === i ? `runs-${r.fundraiserId}` : undefined}>
                    <td>{fundraiserName(r.fundraiserId)}</td>
                    <td>
                      <Link href={runHref(r.fundraiserId, r.runId)}>
                        <code>{r.runReference}</code>
                      </Link>
                    </td>
                    <td>{when(r.createdAt)}</td>
                    <td className="text-right tabular-nums">{r.payouts}</td>
                    <td className="text-right tabular-nums">{r.failed}</td>
                    <td className="text-right tabular-nums">{r.stuck}</td>
                    <td className="text-right tabular-nums">{r.blocked}</td>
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

/** US-20: read-only run record for OC admins; recipients by ID only, no actions. */
export async function OversightRunScreen({ locale, fundraiserId, runId }: { locale: string; fundraiserId: string; runId: string }) {
  await connection();
  const t = await getTranslations({ locale, namespace: "Oversight" });
  const tr = await getTranslations({ locale, namespace: "Runs" });
  const format = await getFormatter({ locale });
  const euros = (cents: number) => format.number(cents / 100, { style: "currency", currency: "EUR" });
  const when = (iso?: string) => (iso ? format.dateTime(new Date(iso), { dateStyle: "medium", timeStyle: "short" }) : "–");
  const run = await loadRun(fundraiserId, runId);
  const back = (
    <Link href="/oversight" className="text-sm">
      ← {t("back")}
    </Link>
  );
  if (!run) {
    return (
      <>
        {back}
        <p className="oc-lead m-0" data-testid="oversight-run-unknown">
          {t("unknown")}
        </p>
      </>
    );
  }
  return (
    <>
      {back}
      <section className="grid gap-3">
        <h1>{t("runTitle", { run: run.reference, fundraiser: fundraiserName(fundraiserId) })}</h1>
        <p className="oc-lead m-0">{t("runLead")}</p>
        <p className="m-0">
          {when(run.createdAt)} · {euros(runTotalCents(run))}
        </p>
      </section>
      <Card className="grid gap-4">
        <div className="overflow-x-auto">
          <table className="oc-table" data-testid="oversight-run-payouts">
            <thead>
              <tr>
                <th scope="col">{t("colPayout")}</th>
                <th scope="col">{t("colRecipient")}</th>
                <th scope="col" className="text-right">{t("colAmount")}</th>
                <th scope="col">{tr("colRoute")}</th>
                <th scope="col">{t("colState")}</th>
                <th scope="col">{tr("colPaidOut")}</th>
                <th scope="col">{tr("colConfirmed")}</th>
              </tr>
            </thead>
            <tbody>
              {run.payouts.map((p) => (
                <tr key={p.id} id={p.reference}>
                  <td>
                    <code>{p.reference}</code>
                  </td>
                  <td>
                    <code>{p.recipientId.slice(0, 8)}</code>
                  </td>
                  <td className="text-right tabular-nums">{euros(p.amountCents)}</td>
                  <td>{tr(`routes.${p.route}`)}</td>
                  <td>
                    <span className="oc-badge">{tr(`states.${p.state}`)}</span>
                    {p.failure ? <span className="block text-sm">{tr(`failures.${p.failure.code}`)}</span> : null}
                    {p.state === "stuck" ? <span className="block text-sm">{t("stuckReason")}</span> : null}
                    {p.blocks ? <BlockList blocks={p.blocks} /> : null}
                  </td>
                  <td>{when(p.paidOutAt)}</td>
                  <td>{when(p.confirmedAt)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>
    </>
  );
}
