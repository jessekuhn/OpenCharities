import { getTranslations } from "next-intl/server";
import { Badge, Card } from "@/components/brand";
import { PUBLISHED_RULES } from "@/features/payout-planner";
import { day, money, STATE_TONE, timestamp } from "./format";
import { getRunStore } from "./get-store";

/**
 * One payout on one screen (T2-M2). Public on purpose: viewing proof needs no
 * login. It identifies the recipient by id only and never shows a name or phone.
 */
export async function PayoutRecordScreen({ locale, reference }: { locale: string; reference: string }) {
  const t = await getTranslations({ locale, namespace: "Payout" });
  const p = await getTranslations({ locale, namespace: "Planner" });
  const store = getRunStore();
  const payout = await store.getPayout(reference);
  if (!payout) {
    return (
      <div className="grid gap-6">
        <h1>{t("notFoundTitle")}</h1>
        <p className="m-0">{t("notFoundText", { reference })}</p>
      </div>
    );
  }
  const run = await store.getRun(payout.runId);
  const zone = PUBLISHED_RULES.timeZone;

  return (
    <div className="grid gap-8">
      <section className="grid gap-2">
        <p className="oc-eyebrow m-0">{t("eyebrow")}</p>
        <h1>{t("title")}</h1>
      </section>

      <Card accent="lavender" className="grid gap-4">
        <dl className="m-0 grid gap-x-6 gap-y-3 sm:grid-cols-[max-content_1fr]">
          <dt className="font-semibold">{t("reference")}</dt>
          <dd className="m-0">{payout.reference}</dd>
          <dt className="font-semibold">{t("source")}</dt>
          <dd className="m-0">{t("sourceValue", { ngoId: payout.ngoId, ngoName: run?.ngoName ?? "" })}</dd>
          <dt className="font-semibold">{t("recipient")}</dt>
          <dd className="m-0">{payout.recipientId}</dd>
          <dt className="font-semibold">{t("amount")}</dt>
          <dd className="m-0">{money(payout.amountCents, locale)}</dd>
          <dt className="font-semibold">{t("state")}</dt>
          <dd className="m-0">
            <Badge tone={STATE_TONE[payout.state]}>{p(`state.${payout.state}`)}</Badge>
          </dd>
          <dt className="font-semibold">{t("channel")}</dt>
          <dd className="m-0">{p(`channel.${payout.cashOutChannel}`)}</dd>
          <dt className="font-semibold">{t("scheduled")}</dt>
          <dd className="m-0">{day(payout.scheduledDate, locale)}</dd>
          <dt className="font-semibold">{t("run")}</dt>
          <dd className="m-0">{payout.runId}</dd>
          {payout.railReference ? (
            <>
              <dt className="font-semibold">{t("railReference")}</dt>
              <dd className="m-0">{payout.railReference}</dd>
            </>
          ) : null}
          {payout.failureReason ? (
            <>
              <dt className="font-semibold">{t("failureReason")}</dt>
              <dd className="m-0">{payout.failureReason}</dd>
            </>
          ) : null}
        </dl>
        <p className="oc-muted m-0">{t("privacyNote")}</p>
      </Card>

      <Card className="grid gap-3">
        <h2>{t("historyTitle")}</h2>
        <ol className="m-0 grid gap-2 pl-5">
          {payout.history.map((h, i) => (
            <li key={`${h.state}-${i}`}>
              <Badge tone={STATE_TONE[h.state]}>{p(`state.${h.state}`)}</Badge> {timestamp(h.at, locale, zone)} · {h.by}
              {h.note ? ` · ${h.note}` : ""}
            </li>
          ))}
        </ol>
      </Card>
    </div>
  );
}
