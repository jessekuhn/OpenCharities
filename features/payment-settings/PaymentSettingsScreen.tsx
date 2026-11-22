import { getTranslations } from "next-intl/server";
import { Badge, Card, Input } from "@/components/brand";
import { SubmitButton } from "@/components/forms/SubmitButton";
import { checkPaymentConfigAction } from "./actions";
import type { ConfigCheck } from "./check";

const RESULTS: readonly ConfigCheck[] = ["refused_live_mode", "refused_live_key", "accepted_test_key", "unrecognised_key", "empty"];

/** The payment configuration surface. It can only ever show test mode. */
export async function PaymentSettingsScreen({ locale, result }: { locale: string; result?: string }) {
  const t = await getTranslations({ locale, namespace: "Settings" });
  const pending = await getTranslations({ locale, namespace: "Pending" });
  const known = RESULTS.find((r) => r === result);
  const refused = known === "refused_live_mode" || known === "refused_live_key";

  return (
    <div className="grid gap-8">
      <Card accent="yellow" flat className="flex flex-wrap items-center gap-3" role="status">
        <Badge tone="warning">{t("testBadge")}</Badge>
        <span>{t("testText")}</span>
      </Card>

      <section className="grid gap-2">
        <h1>{t("title")}</h1>
        <p className="oc-lead m-0">{t("lead")}</p>
      </section>

      {known ? (
        <Card accent={refused ? "yellow" : "mint"} role={refused ? "alert" : "status"} className="grid gap-2">
          <h2>{refused ? t("refusedTitle") : t("checkedTitle")}</h2>
          <p className="m-0">{t(`result.${known}`)}</p>
        </Card>
      ) : null}

      <Card className="grid gap-4">
        <dl className="m-0 grid gap-x-6 gap-y-2 sm:grid-cols-[max-content_1fr]">
          <dt className="font-semibold">{t("modeLabel")}</dt>
          <dd className="m-0">
            <Badge tone="warning">{t("modeValue")}</Badge>
          </dd>
          <dt className="font-semibold">{t("railLabel")}</dt>
          <dd className="m-0">{t("railValue")}</dd>
          <dt className="font-semibold">{t("balanceLabel")}</dt>
          <dd className="m-0">{t("balanceValue")}</dd>
        </dl>
      </Card>

      <Card className="grid gap-5">
        <h2>{t("formTitle")}</h2>
        <form action={checkPaymentConfigAction} className="grid gap-5">
          <input type="hidden" name="locale" value={locale} />
          <Input id="settings-key" name="key" type="password" label={t("keyLabel")} hint={t("keyHint")} autoComplete="off" />
          <div className="flex items-center gap-3">
            <input id="settings-live" name="liveMode" type="checkbox" className="h-5 w-5" />
            <label htmlFor="settings-live">{t("liveLabel")}</label>
          </div>
          <div>
            <SubmitButton pendingLabel={pending("checking")}>{t("save")}</SubmitButton>
          </div>
        </form>
      </Card>
    </div>
  );
}
