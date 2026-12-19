import { LogOut } from "lucide-react";
import { getTranslations } from "next-intl/server";
import { Wordmark } from "@/components/brand";
import { CircleAlert } from "lucide-react";
import { can, fundraiserName, isOcAdmin, signOutAction, type StaffSession } from "@/features/auth";
import { getReviewRepository } from "@/features/review/get-repository";
import { Link } from "@/i18n/routing";
import { CockpitNav, type NavSectionView } from "./CockpitNav";
import { NAV_SECTIONS } from "./nav";

/**
 * The frame of the aid distribution module, modeled on the OpenCharities demo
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
  // US-33: each role sees only the screens it may use (the pages check again on the server).
  const sections: NavSectionView[] = NAV_SECTIONS.map((section) => ({
    label: t(section.labelKey),
    items: section.items
      // US-19: OC admins see the review queue only; fundraiser staff never see it.
      .filter((item) => (item.audience === "oc") === Boolean(staff && isOcAdmin(staff)))
      .filter((item) => !item.permission || (staff && can(staff.role, item.permission)))
      .map((item) => ({ href: item.href, label: t(item.labelKey), icon: item.icon })),
  })).filter((section) => section.items.length > 0);

  // US-19: staff of an inactive or closed account see why on every screen.
  const review = staff && !isOcAdmin(staff) ? await getReviewRepository().get(staff.fundraiserId) : null;
  const inactive = review && review.account !== "active" ? review : null;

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
          <div className="flex flex-wrap items-center gap-3">
            {staff ? (
              <>
                <span className="text-sm" data-testid="signed-in-as">
                  {t("signedInAs", { name: staff.name, fundraiser: fundraiserName(staff.fundraiserId), role: t(`roles.${staff.role}`) })}
                </span>
                <form action={signOutAction}>
                  <button type="submit" className="oc-nav-link text-sm">
                    <LogOut size={16} aria-hidden="true" />
                    {t("signOut")}
                  </button>
                </form>
              </>
            ) : null}
          </div>
        </header>

        <div className="oc-topbar px-4 py-3 md:hidden">
          <CockpitNav sections={sections} label={t("navLabel")} />
        </div>

        <main className="mx-auto grid w-full max-w-6xl content-start gap-8 px-4 py-8 md:px-8">
          {inactive ? (
            <div role="status" className="oc-alert" data-tone="warning" data-testid="account-inactive">
              <CircleAlert size={20} aria-hidden="true" className="oc-alert-icon" />
              <span>
                {t(inactive.account === "closed" ? "accountClosed" : `accountInactive.${inactive.provider.status}`, { reason: inactive.provider.reason })}
              </span>
            </div>
          ) : null}
          {children}
        </main>
      </div>
    </div>
  );
}
