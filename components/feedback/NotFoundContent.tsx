import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { Card, Wordmark } from "@/components/brand";

/**
 * Body of every 404 page. Shared by the localized not-found page and the
 * global one (which has no locale and renders in English). Uses next/link with
 * explicit locale paths, because the global page has no next-intl context.
 */
export async function NotFoundContent({ locale }: { locale: string }) {
  const t = await getTranslations({ locale, namespace: "NotFound" });
  return (
    <main className="mx-auto grid w-full max-w-xl content-start gap-6 px-5 py-16">
      <Link href={`/${locale}`} aria-label={t("home")} className="no-underline">
        <Wordmark />
      </Link>
      <Card accent="blue" className="grid gap-3">
        <h1>{t("title")}</h1>
        <p className="m-0">{t("text")}</p>
        <div className="flex flex-wrap gap-4">
          <Link href={`/${locale}/overview`} className="oc-btn">
            {t("module")}
          </Link>
          <Link href={`/${locale}`} className="oc-btn" data-variant="secondary">
            {t("home")}
          </Link>
        </div>
      </Card>
    </main>
  );
}
