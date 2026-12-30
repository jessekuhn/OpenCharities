import { FlaskConical } from "lucide-react";
import { connection } from "next/server";
import { getFormatter, getTranslations } from "next-intl/server";
import { Card } from "@/components/brand";
import { getPaymentConfigRepository } from "./get-repository";
import { PaymentConfigForm } from "./PaymentConfigForm";
import { ProviderCard } from "./ProviderCard";

/** US-18: the payment configuration surface. Whatever is tried here, it can only ever show test mode. */
export async function PaymentSettingsScreen({ locale, fundraiserId, notice, noticeProvider }: { locale: string; fundraiserId: string; notice?: string; noticeProvider?: string }) {
  await connection(); // read the saved configuration per request, never at build time
  const t = await getTranslations({ locale, namespace: "PaymentSettings" });
  const format = await getFormatter({ locale });
  const current = await getPaymentConfigRepository(fundraiserId).get();

  return (
    <>
      <section className="grid gap-3">
        <h1>{t("title")}</h1>
        <p className="oc-lead m-0">{t("lead")}</p>
      </section>

      <ProviderCard locale={locale} fundraiserId={fundraiserId} notice={notice} noticeProvider={noticeProvider} />

      <Card accent="yellow" className="grid gap-4" data-testid="current-config">
        <h2>{t("currentTitle")}</h2>
        <dl className="m-0 grid gap-x-8 gap-y-3 sm:grid-cols-[max-content_1fr]">
          <dt className="font-semibold">{t("mode")}</dt>
          <dd className="m-0">
            <span className="oc-badge" data-tone="warning">
              <FlaskConical size={16} aria-hidden="true" />
              {t("modeTest")}
            </span>
          </dd>
          <dt className="font-semibold">{t("network")}</dt>
          <dd className="m-0">{t(`networks.${current?.network ?? "simulated"}`)}</dd>
          <dt className="font-semibold">{t("key")}</dt>
          <dd className="m-0">{current?.keyHint ?? t("keyNone")}</dd>
          <dt className="font-semibold">{t("savedAt")}</dt>
          <dd className="m-0">
            {current ? format.dateTime(new Date(current.savedAt), { dateStyle: "medium", timeStyle: "short" }) : t("neverSaved")}
          </dd>
        </dl>
      </Card>

      <Card className="grid gap-4">
        <h2>{t("formTitle")}</h2>
        <p className="m-0">{t("formLead")}</p>
        <PaymentConfigForm savedNetwork={current?.network ?? "simulated"} />
      </Card>
    </>
  );
}
