import { Ban } from "lucide-react";
import { getTranslations } from "next-intl/server";
import { fundraiserName } from "@/features/auth";
import { DashboardCards } from "@/features/dashboard/DashboardCards";
import { FirstRunCard } from "@/features/first-run";
import { VerificationCard } from "@/features/registration";

// Permissions (US-33, US-05) and the OC review queue (US-19) that can send someone back here.
const DENIED = ["plan", "pay_out", "verify_recipients", "manage_restrictions", "manage_payment_settings", "manage_team", "oc_admin"] as const;

/** Start screen: the first steps until a run is paid out, then what is happening in the workspace. */
export async function OverviewScreen({ locale, fundraiserId, denied, notice, canSimulate = false }: { locale: string; fundraiserId: string; denied?: string; notice?: string; canSimulate?: boolean }) {
  const t = await getTranslations({ locale, namespace: "Overview" });
  const deniedPermission = DENIED.find((p) => p === denied);
  return (
    <>
      <section className="grid gap-3">
        <p className="oc-eyebrow m-0" data-testid="workspace-name">
          {t("workspace", { fundraiser: fundraiserName(fundraiserId) })}
        </p>
        <h1>{t("title")}</h1>
        <p className="oc-lead m-0">{t("lead")}</p>
      </section>
      {deniedPermission ? (
        <div role="alert" className="oc-alert" data-testid="access-denied">
          <Ban size={20} aria-hidden="true" className="oc-alert-icon" />
          <span>{t(`denied.${deniedPermission}`)}</span>
        </div>
      ) : null}
      <VerificationCard locale={locale} fundraiserId={fundraiserId} canSimulate={canSimulate} notice={notice} />
      <FirstRunCard locale={locale} fundraiserId={fundraiserId} notice={notice} />
      <DashboardCards locale={locale} fundraiserId={fundraiserId} />
    </>
  );
}
