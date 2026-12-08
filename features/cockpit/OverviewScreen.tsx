import { getTranslations } from "next-intl/server";
import { Card } from "@/components/brand";
import { fundraiserName } from "@/features/auth";

/** Start screen of the module. Grows as stories add screens (run overview, pot balance, ...). */
export async function OverviewScreen({ locale, fundraiserId }: { locale: string; fundraiserId: string }) {
  const t = await getTranslations({ locale, namespace: "Overview" });
  return (
    <>
      <section className="grid gap-3">
        <p className="oc-eyebrow m-0" data-testid="workspace-name">
          {t("workspace", { fundraiser: fundraiserName(fundraiserId) })}
        </p>
        <h1>{t("title")}</h1>
        <p className="oc-lead m-0">{t("lead")}</p>
      </section>
      <Card accent="blue" className="grid gap-2">
        <h2>{t("howTitle")}</h2>
        <p className="m-0">{t("howText")}</p>
      </Card>
    </>
  );
}
