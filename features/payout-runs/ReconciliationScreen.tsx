import { connection } from "next/server";
import { getFormatter, getTranslations } from "next-intl/server";
import { Button, Card } from "@/components/brand";
import { getRecipientRepository } from "@/features/recipients/get-repository";
import { Link } from "@/i18n/routing";
import { getPayoutRunRepository } from "./get-repository";
import { CALL_OUTCOMES } from "./proofs";
import { drawSampleAction, recordCallAction } from "./reconcile-actions";
import { callFlagged, canRedraw, reconcile, sampledPayouts, sampleSize } from "./reconcile";
import type { Payout } from "./run";

const NOTICES = ["sample_drawn", "sample_nothing_sent", "sample_calls_recorded", "call_recorded", "call_outcome_missing", "call_not_possible"] as const;
const GOOD = ["sample_drawn", "call_recorded"];

/** US-11: matched and unmatched payouts of a run, and a random sample for phone checks with each call's result. */
export async function ReconciliationScreen({ locale, fundraiserId, id, canPayOut, notice }: { locale: string; fundraiserId: string; id: string; canPayOut: boolean; notice?: string }) {
  await connection();
  const t = await getTranslations({ locale, namespace: "Reconcile" });
  const tr = await getTranslations({ locale, namespace: "Runs" });
  const format = await getFormatter({ locale });
  const run = await getPayoutRunRepository(fundraiserId).get(id);
  if (!run) {
    return (
      <Link href="/runs" className="text-sm">
        ← {tr("back")}
      </Link>
    );
  }
  const recipients = new Map((await getRecipientRepository(fundraiserId).list({ includeArchived: true })).map((r) => [r.id, r]));
  const euros = (cents: number) => format.number(cents / 100, { style: "currency", currency: "EUR" });
  const when = (iso?: string) => (iso ? format.dateTime(new Date(iso), { dateStyle: "medium", timeStyle: "short" }) : "–");
  const { matched, awaiting, notSent } = reconcile(run);
  const sample = sampledPayouts(run);
  const shown = NOTICES.find((n) => n === notice);
  const sentCount = matched.length + awaiting.length;

  const list = (payouts: Payout[], testId: string, empty: string, dateOf: (p: Payout) => string | undefined) =>
    payouts.length === 0 ? (
      <p className="oc-muted m-0">{empty}</p>
    ) : (
      <ul className="m-0 grid gap-1 pl-5" data-testid={testId}>
        {payouts.map((p) => (
          <li key={p.id}>
            <code>{p.reference}</code> · {p.recipientName} · {euros(p.amountCents)} · {when(dateOf(p))}
          </li>
        ))}
      </ul>
    );

  return (
    <>
      <section className="grid gap-3">
        <Link href={`/runs/${run.id}`} className="text-sm">
          ← {t("back", { run: run.reference })}
        </Link>
        <h1>{t("title", { run: run.reference })}</h1>
        <p className="oc-lead m-0">{t("lead")}</p>
        <p className="m-0" data-testid="reconcile-summary">
          {t("summary", { matched: matched.length, awaiting: awaiting.length, notSent: notSent.length })}
        </p>
      </section>

      {shown ? (
        <p role="status" className="oc-alert m-0" data-tone={GOOD.includes(shown) ? "success" : undefined} data-testid="reconcile-notice">
          {t(`notices.${shown}`)}
        </p>
      ) : null}

      <div className="grid gap-4 md:grid-cols-2">
        <Card accent="mint" className="grid gap-2">
          <h2>{t("matchedTitle", { count: matched.length })}</h2>
          {list(matched, "matched-list", t("matchedEmpty"), (p) => p.confirmedAt)}
        </Card>
        <Card accent="yellow" className="grid gap-2">
          <h2>{t("awaitingTitle", { count: awaiting.length })}</h2>
          {list(awaiting, "awaiting-list", t("awaitingEmpty"), (p) => p.paidOutAt)}
        </Card>
      </div>

      <Card accent="blue" className="grid gap-4" data-testid="sample">
        <h2>{t("sampleTitle")}</h2>
        <p className="m-0 text-sm">{t("sampleText", { size: sampleSize(sentCount), sent: sentCount })}</p>
        {run.sample ? (
          <p className="oc-muted m-0 text-sm">{t("sampleDrawn", { by: run.sample.drawnByName, at: when(run.sample.drawnAt), count: sample.length })}</p>
        ) : null}
        {canPayOut && sentCount > 0 && canRedraw(run) ? (
          <form action={drawSampleAction.bind(null, run.id)}>
            <Button type="submit" variant={run.sample ? "secondary" : "primary"}>
              {run.sample ? t("redraw") : t("draw")}
            </Button>
          </form>
        ) : null}
        {sample.length > 0 ? (
          <ul className="m-0 grid list-none gap-4 p-0">
            {sample.map((p) => {
              const r = recipients.get(p.recipientId);
              const c = p.phoneCheck;
              return (
                <li key={p.id} className="grid gap-2 border-t pt-3" data-testid={`call-${p.reference}`}>
                  <strong>
                    <code>{p.reference}</code> · {p.recipientName} · {euros(p.amountCents)} · {tr(`states.${p.state}`)}
                  </strong>
                  <span className="text-sm">{r?.mobileMoney ? t("callNumber", { number: r.mobileMoney }) : t("noNumber")}</span>
                  {c ? (
                    <p className="m-0 text-sm" data-testid={`call-result-${p.reference}`}>
                      <span className="oc-badge mr-2" data-tone={callFlagged(c) ? "risk" : (c.outcome ?? "received") === "received" ? "success" : "warning"}>
                        {t(`outcomes.${c.outcome ?? "received"}`)}
                      </span>
                      {t("callBy", { by: c.byName, at: when(c.at) })}
                      {c.note ? `: ${c.note}` : ""}
                      {callFlagged(c) ? <span className="block font-semibold">{t("flagged")}</span> : null}
                    </p>
                  ) : canPayOut ? (
                    <form action={recordCallAction.bind(null, run.id, p.id)} className="grid gap-2">
                      <fieldset className="flex flex-wrap gap-4">
                        <legend className="sr-only">{t("outcomeLabel", { reference: p.reference })}</legend>
                        {CALL_OUTCOMES.map((o) => (
                          <label key={o} className="flex items-center gap-2 text-sm">
                            <input type="radio" name="outcome" value={o} required />
                            {t(`outcomes.${o}`)}
                          </label>
                        ))}
                      </fieldset>
                      <label className="grid gap-1 text-sm font-semibold" htmlFor={`note-${p.id}`}>
                        {t("noteLabel")}
                        <input id={`note-${p.id}`} name="note" maxLength={300} className="oc-input font-normal" />
                      </label>
                      <div>
                        <Button type="submit" aria-label={t("recordLabel", { reference: p.reference })}>
                          {t("record")}
                        </Button>
                      </div>
                    </form>
                  ) : (
                    <span className="oc-muted text-sm">{t("notCalled")}</span>
                  )}
                </li>
              );
            })}
          </ul>
        ) : null}
      </Card>
    </>
  );
}
