import { getTranslations } from "next-intl/server";
import { LanguageSwitcher, PageShell } from "@/components/brand";

/** The starter's frame (wordmark header, reading column, purple footer) for the landing page and examples. */
export default async function SiteLayout({
  children,
  params,
}: {
  children: React.ReactNode;
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "Common" });
  return (
    <PageShell homeLabel={t("home")} footerNote={t("footer")} headerEnd={<LanguageSwitcher />}>
      {children}
    </PageShell>
  );
}
