import { getTranslations } from "next-intl/server";
import { Badge, Card } from "@/components/brand";
import { SubmitButton } from "@/components/forms/SubmitButton";
import { getCurrentUser, hasRole, LoginWall } from "@/features/access";
import { Link } from "@/i18n/routing";
import { confirmPayoutAction } from "./actions";
import { day, money, STATE_TONE } from "./format";
import { getRunStore } from "./get-store";

const OUTCOMES = ["confirmed", "failed", "not_found", "not_yours", "not_delivered"] as const;

/** A recipient's own payouts, with the confirm-receipt step for delivered ones. Recipients only. */
export async function RecipientScreen({ locale, outcome, reference }: { locale: string; outcome?: string; reference?: string }) {
  const t = await getTranslations({ locale, namespace: "Recipient" });
  const p = await getTranslations({ locale, namespace: "Planner" });
  const pending = await getTranslations({ locale, namespace: "Pending" });
  const user = await getCurrentUser();
  if (!hasRole(user, "recipient") || !user.recipientId) {
    return (
      <div className="grid gap-8">
        <LoginWall locale={locale} next="/my-payouts" signedIn={Boolean(user)} />
      </div>
    );
  }

  const payouts = await getRunStore().listPayouts({ recipientId: user.recipientId });
  const knownOutcome = OUTCOMES.find((o) => o === outcome);

  return (
    <div className="grid gap-8">
      <section className="grid gap-2">
        <h1>{t("title", { id: user.recipientId })}</h1>
        <p className="oc-lead m-0">{t("lead")}</p>
      </section>

      {knownOutcome ? (
        <Card accent={knownOutcome === "confirmed" ? "mint" : "yellow"} role="status">
          {t(`outcome.${knownOutcome}`, { reference: reference ?? "" })}
        </Card>
      ) : null}

      {payouts.length === 0 ? <Card accent="lavender">{t("empty")}</Card> : null}

      {payouts.map((x) => (
        <Card key={x.reference} accent="blue" className="grid gap-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2>{money(x.amountCents, locale)}</h2>
            <Badge tone={STATE_TONE[x.state]}>{p(`state.${x.state}`)}</Badge>
          </div>
          <p className="m-0">
            {t("details", { channel: p(`channel.${x.cashOutChannel}`), date: day(x.scheduledDate, locale) })}
          </p>
          <p className="m-0">
            <Link href={`/payouts/${x.reference}`}>{x.reference}</Link>
          </p>
          {x.state === "delivered" ? (
            <div className="grid gap-3">
              <p className="m-0">{t("question")}</p>
              <div className="flex flex-wrap gap-4">
                <form action={confirmPayoutAction}>
                  <input type="hidden" name="locale" value={locale} />
                  <input type="hidden" name="reference" value={x.reference} />
                  <input type="hidden" name="received" value="yes" />
                  <SubmitButton pendingLabel={pending("confirming")}>{t("yes")}</SubmitButton>
                </form>
                <form action={confirmPayoutAction}>
                  <input type="hidden" name="locale" value={locale} />
                  <input type="hidden" name="reference" value={x.reference} />
                  <input type="hidden" name="received" value="no" />
                  <SubmitButton variant="secondary" pendingLabel={pending("confirming")}>
                    {t("no")}
                  </SubmitButton>
                </form>
              </div>
            </div>
          ) : null}
        </Card>
      ))}
    </div>
  );
}
