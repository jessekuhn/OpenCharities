import { notFound } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { Button, Card } from "@/components/brand";
import { fundraiserName } from "@/features/auth";
import { Link } from "@/i18n/routing";
import { finishConnectAction } from "./connect-actions";
import { enabledProvider } from "./providers";

/** US-22: the provider's onboarding, simulated. Only providers on OC's enabled list have one. */
export async function ProviderOnboardingScreen({ locale, fundraiserId, providerId, returnTo }: { locale: string; fundraiserId: string; providerId: string; returnTo?: string }) {
  const provider = enabledProvider(providerId);
  if (!provider) notFound();
  const t = await getTranslations({ locale, namespace: "Providers" });
  return (
    <>
      <section className="grid gap-3">
        <p className="oc-eyebrow m-0">{t("onboardingEyebrow")}</p>
        <h1>{t("onboardingTitle", { provider: provider.name })}</h1>
        <p className="oc-lead m-0">{t("onboardingLead")}</p>
        <p className="m-0">{t(`about.${provider.id}`)}</p>
      </section>
      <Card accent="blue" className="grid gap-4" data-testid="provider-onboarding">
        <dl className="m-0 grid gap-x-8 gap-y-3 sm:grid-cols-[max-content_1fr]">
          <dt className="font-semibold">{t("holder")}</dt>
          <dd className="m-0">{fundraiserName(fundraiserId)}</dd>
          <dt className="font-semibold">{t("account")}</dt>
          <dd className="m-0">
            <code>{fundraiserId}</code>
          </dd>
          <dt className="font-semibold">{t("permissionsLabel")}</dt>
          <dd className="m-0">{provider.roles.map((r) => t(`permissions.${r}`)).join(" ")}</dd>
        </dl>
        <form action={finishConnectAction.bind(null, provider.id, returnTo)} className="flex flex-wrap items-center gap-4">
          <Button type="submit">{t("finish")}</Button>
          <Link href="/settings/payments">{t("cancel")}</Link>
        </form>
      </Card>
    </>
  );
}
