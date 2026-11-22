import { getTranslations } from "next-intl/server";
import { LanguageSwitcher, PageShell } from "@/components/brand";
import { UserMenu } from "@/features/access";

/** The starter's own pages (landing, examples, sign-in) keep the template frame. */
export default async function SiteLayout({ children, params }: { children: React.ReactNode; params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "Common" });
  return (
    <PageShell
      homeLabel={t("home")}
      footerNote={t("footer")}
      headerEnd={
        <div className="flex flex-wrap items-center justify-end gap-4">
          <UserMenu locale={locale} />
          <LanguageSwitcher />
        </div>
      }
    >
      {children}
    </PageShell>
  );
}
