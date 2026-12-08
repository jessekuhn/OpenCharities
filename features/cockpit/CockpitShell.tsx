import { LogOut } from "lucide-react";
import { getTranslations } from "next-intl/server";
import { LanguageSwitcher, Wordmark } from "@/components/brand";
import { fundraiserName, signOutAction, type StaffSession } from "@/features/auth";
import { Link } from "@/i18n/routing";
import { CockpitNav, type NavSectionView } from "./CockpitNav";
import { NAV_SECTIONS } from "./nav";

/**
 * The frame of the aid distribution module, modelled on the OpenCharities demo
 * cockpits: a white sidebar with grouped navigation, a slim top bar, and the
 * screen itself on beige.
 */
export async function CockpitShell({
  locale,
  staff,
  children,
}: {
  locale: string;
  staff: StaffSession | null;
  children: React.ReactNode;
}) {
  const t = await getTranslations({ locale, namespace: "Cockpit" });
  const sections: NavSectionView[] = NAV_SECTIONS.map((section) => ({
    label: t(section.labelKey),
    items: section.items.map((item) => ({ href: item.href, label: t(item.labelKey), icon: item.icon })),
  }));

  return (
    <div className="flex min-h-screen">
      <aside className="oc-sidebar hidden w-64 shrink-0 flex-col gap-8 p-4 md:flex">
        <Link href="/overview" className="grid gap-1 px-3 py-1 no-underline" aria-label={t("homeLabel")}>
          <Wordmark />
          <span className="oc-muted text-sm">{t("product")}</span>
        </Link>
        <CockpitNav sections={sections} label={t("navLabel")} />
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="oc-topbar flex min-h-16 flex-wrap items-center justify-between gap-3 px-4 py-2 md:px-6">
          <span className="font-semibold md:hidden">{t("product")}</span>
          <Link href="/" className="hidden text-sm md:inline">
            {t("starterHome")}
          </Link>
          <div className="flex flex-wrap items-center gap-3">
            {staff ? (
              <>
                <span className="text-sm" data-testid="signed-in-as">
                  {t("signedInAs", { name: staff.name, fundraiser: fundraiserName(staff.fundraiserId) })}
                </span>
                <form action={signOutAction}>
                  <button type="submit" className="oc-nav-link text-sm">
                    <LogOut size={16} aria-hidden="true" />
                    {t("signOut")}
                  </button>
                </form>
              </>
            ) : null}
            <LanguageSwitcher />
          </div>
        </header>

        <div className="oc-topbar px-4 py-3 md:hidden">
          <CockpitNav sections={sections} label={t("navLabel")} />
        </div>

        <main className="mx-auto grid w-full max-w-6xl content-start gap-8 px-4 py-8 md:px-8">{children}</main>
      </div>
    </div>
  );
}
