import { CircleAlert, FlaskConical } from "lucide-react";
import { getFormatter, getTranslations } from "next-intl/server";
import { Button, Card, Input } from "@/components/brand";
import { recordPhoneCheckAction, setShareableAction, simulateDaysAction, uploadDocumentAction } from "./proof-actions";
import { daysSince, FOLLOW_UP_DAYS, needsFollowUp, proofKinds } from "./proofs";
import type { PayoutRun } from "./run";

/**
 * US-27: per paid payout, how its arrival is proven, a flag when nothing proves
 * arrival 14 days after pay-out, and (for staff who pay out) forms to add a
 * document or a phone sample check.
 */
export async function ProofsCard({
  locale,
  run,
  canPayOut,
  now,
  sensitiveRecipients,
}: {
  locale: string;
  run: PayoutRun;
  canPayOut: boolean;
  now: Date;
  /** US-29: recipients whose files may never be shown to donors. */
  sensitiveRecipients: ReadonlySet<string>;
}) {
  const t = await getTranslations({ locale, namespace: "Proofs" });
  const tc = await getTranslations({ locale, namespace: "Reconcile" });
  const format = await getFormatter({ locale });
  const when = (iso: string) => format.dateTime(new Date(iso), { dateStyle: "medium", timeStyle: "short" });
  const paid = run.payouts.filter((p) => p.paidOutAt && (p.state === "paid_out" || p.state === "confirmed"));
  if (paid.length === 0) return null;
  const size = (bytes: number) => (bytes < 1024 ? `${bytes} B` : `${format.number(bytes / 1024, { maximumFractionDigits: 0 })} KB`);

  return (
    <Card accent="lavender" className="grid gap-4" data-testid="run-proofs">
      <h2 id="run-proofs-title">{t("title")}</h2>
      <p className="m-0 text-sm">{t("lead", { days: FOLLOW_UP_DAYS })}</p>
      <ul className="m-0 grid list-none gap-4 p-0">
        {paid.map((p) => {
          const flagged = needsFollowUp(p, now);
          return (
            <li key={p.id} id={`proof-${p.reference}`} className="grid gap-2 border-t pt-3" data-testid={`proofs-${p.reference}`}>
              <div className="flex flex-wrap items-center gap-2">
                <code>{p.reference}</code>
                <span>{p.recipientName}</span>
                {proofKinds(p).map((k) => (
                  <span key={k} className="oc-badge" data-tone={k === "provider_report" ? undefined : "success"}>
                    {t(`kinds.${k}`)}
                  </span>
                ))}
              </div>
              {flagged ? (
                <p className="oc-alert m-0" data-tone="warning" data-testid={`follow-up-${p.reference}`}>
                  <CircleAlert size={20} aria-hidden="true" className="oc-alert-icon" />
                  {t("followUp", { days: daysSince(p.paidOutAt!, now) })}
                </p>
              ) : null}
              {p.documents?.length ? (
                <ul className="m-0 grid gap-1 pl-5 text-sm">
                  {p.documents.map((d) => (
                    <li key={d.id}>
                      <a href={`/${locale}/runs/${run.id}/documents/${d.id}`} target="_blank" rel="noreferrer">
                        {d.name}
                      </a>{" "}
                      <span className="oc-muted">{t("documentMeta", { size: size(d.size), by: d.uploadedByName, at: when(d.uploadedAt), hash: d.sha256.slice(0, 12) })}</span>
                      {d.uploadedBy === "recipient" ? <span className="oc-muted"> · {t("byRecipient")}</span> : null}{" "}
                      {sensitiveRecipients.has(p.recipientId) ? (
                        <span className="oc-badge" data-testid={`doc-share-${d.id}`}>
                          {t("sensitiveNoShare")}
                        </span>
                      ) : (
                        <span className="inline-flex flex-wrap items-center gap-2">
                          <span className="oc-badge" data-tone={d.shareable ? "success" : undefined} data-testid={`doc-share-${d.id}`}>
                            {d.shareable ? t("shareable") : t("hidden")}
                          </span>
                          {canPayOut ? (
                            <form action={setShareableAction.bind(null, run.id, p.id, d.id, !d.shareable)} className="inline">
                              <button type="submit" className="oc-link-button text-sm">
                                {d.shareable ? t("hide") : t("share")}
                              </button>
                            </form>
                          ) : null}
                        </span>
                      )}
                    </li>
                  ))}
                </ul>
              ) : null}
              {p.phoneCheck ? (
                <p className="m-0 text-sm" data-testid={`phone-${p.reference}`}>
                  {t("phoneDone", { by: p.phoneCheck.byName, at: when(p.phoneCheck.at), outcome: tc(`outcomes.${p.phoneCheck.outcome ?? "received"}`) })}
                  {p.phoneCheck.note ? ` (${p.phoneCheck.note})` : null}
                </p>
              ) : null}
              {canPayOut ? (
                <details>
                  <summary className="cursor-pointer text-sm font-semibold">{t("add")}</summary>
                  <div className="mt-2 grid gap-4 sm:grid-cols-2">
                    <form action={uploadDocumentAction.bind(null, run.id, p.id)} className="grid content-start gap-2">
                      <label className="grid gap-1 text-sm font-semibold" htmlFor={`doc-${p.id}`}>
                        {t("documentLabel")}
                        <input id={`doc-${p.id}`} name="document" type="file" accept="application/pdf,image/jpeg,image/png" required className="font-normal" />
                      </label>
                      <span className="oc-muted text-sm">{t("documentHint")}</span>
                      <div>
                        <Button type="submit" variant="secondary">
                          {t("upload")}
                        </Button>
                      </div>
                    </form>
                    {p.phoneCheck ? null : (
                      <form action={recordPhoneCheckAction.bind(null, run.id, p.id)} className="grid content-start gap-2">
                        <Input id={`phone-${p.id}`} name="note" required maxLength={300} label={t("phoneLabel")} hint={t("phoneHint")} />
                        <div>
                          <Button type="submit" variant="secondary">
                            {t("phoneRecord")}
                          </Button>
                        </div>
                      </form>
                    )}
                  </div>
                </details>
              ) : null}
            </li>
          );
        })}
      </ul>
      {canPayOut ? (
        <form action={simulateDaysAction.bind(null, run.id)} className="grid gap-2 border-t pt-3" data-testid="simulate-days">
          <p className="m-0 flex items-center gap-2 text-sm">
            <FlaskConical size={16} aria-hidden="true" />
            {run.simulatedDaysPassed ? t("simulatedSoFar", { days: run.simulatedDaysPassed }) : t("simulateText")}
          </p>
          <div>
            <Button type="submit" variant="secondary">
              {t("simulate")}
            </Button>
          </div>
        </form>
      ) : null}
    </Card>
  );
}
