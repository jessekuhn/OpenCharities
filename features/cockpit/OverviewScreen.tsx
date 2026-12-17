import { Ban } from "lucide-react";
import { getTranslations } from "next-intl/server";
import { Card } from "@/components/brand";
import { fundraiserName, type Permission } from "@/features/auth";

const DENIED: readonly Permission[] = ["plan", "pay_out", "manage_payment_settings", "manage_team"];

/** Start screen of the module. Grows as stories add screens (run overview, pot balance, ...). */
export async function OverviewScreen({ locale, fundraiserId, denied }: { locale: string; fundraiserId: string; denied?: string }) {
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
      <Card accent="blue" className="grid gap-2">
        <h2>{t("howTitle")}</h2>
        <p className="m-0">{t("howText")}</p>
      </Card>
    </>
  );
}
