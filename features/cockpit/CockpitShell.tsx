import { HandHeart } from "lucide-react";
import { getTranslations } from "next-intl/server";
import { LanguageSwitcher } from "@/components/brand";
import { getCurrentUser, hasRole, signOutAction, type SessionUser } from "@/features/access";
import { NotificationBell } from "@/features/notifications";
import { Link } from "@/i18n/routing";
import { CockpitNav, type NavSection } from "./CockpitNav";

type T = Awaited<ReturnType<typeof getTranslations>>;

function sectionsFor(user: SessionUser | null, t: T): NavSection[] {
  const workspace: NavSection["items"] = [];
  const reporting: NavSection["items"] = [];
  if (hasRole(user, "planner")) {
    workspace.push(
      { href: "/dashboard", label: t("navDashboard"), icon: "dashboard" },
      { href: "/planner", label: t("navPlanner"), icon: "planner" },
      { href: "/runs", label: t("navRuns"), icon: "runs" },
    );
    reporting.push(
      { href: "/reconciliation", label: t("navReconciliation"), icon: "reconciliation" },
      { href: "/reports", label: t("navReports"), icon: "reports" },
      { href: "/route-costs", label: t("navRouteCosts"), icon: "routeCosts" },
    );
  }
  if (hasRole(user, "reviewer")) workspace.push({ href: "/onboarding", label: t("navOnboarding"), icon: "onboarding" });
  if (hasRole(user, "recipient")) workspace.push({ href: "/my-payouts", label: t("navMyPayouts"), icon: "myPayouts" });
  if (!user) workspace.push({ href: "/login", label: t("navSignIn"), icon: "signIn" });

  const sections: NavSection[] = [{ label: t("sectionWorkspace"), items: workspace }];
  if (reporting.length > 0) sections.push({ label: t("sectionReporting"), items: reporting });
  sections.push({ label: t("sectionSettings"), items: [{ href: "/settings/payments", label: t("navSettings"), icon: "settings" }] });
  return sections;
}

function initials(name: string): string {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(-2)
    .map((w) => w[0]?.toUpperCase() ?? "")
    .join("");
}

/**
 * The frame of the payout tool, modelled on the OpenCharities cockpit demos:
 * a white sidebar with grouped navigation, a slim top bar with the test-mode
 * pill and the signed-in user, and the screen itself on beige.
 */
export async function CockpitShell({ locale, children }: { locale: string; children: React.ReactNode }) {
  const t = await getTranslations({ locale, namespace: "Cockpit" });
  const n = await getTranslations({ locale, namespace: "NotificationBell" });
  const user = await getCurrentUser();
  const sections = sectionsFor(user, t);
  const roleLabel = hasRole(user, "planner") ? t("rolePlanner") : hasRole(user, "recipient") ? t("roleRecipient") : null;

  return (
    <div className="flex min-h-screen">
      <aside className="hidden w-64 shrink-0 flex-col gap-6 border-r border-brand-border bg-brand-white p-4 md:flex">
        <Link href={hasRole(user, "planner") ? "/dashboard" : "/"} className="flex items-center gap-3 px-2 py-1 no-underline">
          <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-brand-purple text-brand-white">
            <HandHeart size={20} aria-hidden="true" />
          </span>
          <span className="grid leading-tight">
            <span className="font-bold text-brand-text">OpenCharities</span>
            <span className="text-sm text-brand-text-muted">{t("product")}</span>
          </span>
        </Link>
        <CockpitNav sections={sections} label={t("navLabel")} />
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-10 flex min-h-16 flex-wrap items-center justify-between gap-3 border-b border-brand-border bg-brand-white px-4 py-2 md:px-6">
          <span className="oc-badge" data-tone="neutral">
            <span aria-hidden="true">●</span> {t("testPill")}
          </span>
          <div className="flex flex-wrap items-center gap-4">
            {user ? (
              <NotificationBell
                locale={locale}
                labels={{
                  open: n("open"),
                  title: n("title"),
                  empty: n("empty"),
                  markRead: n("markRead"),
                  enableDesktop: n("enableDesktop"),
                  desktopOn: n("desktopOn"),
                  desktopBlocked: n("desktopBlocked"),
                }}
              />
            ) : null}
            {user ? (
              <div className="flex items-center gap-3">
                <span
                  aria-hidden="true"
                  className="flex h-10 w-10 items-center justify-center rounded-full bg-brand-lavender text-sm font-bold text-brand-purple"
                >
                  {initials(user.displayName)}
                </span>
                <span className="grid text-sm leading-tight">
                  <span className="font-semibold">{user.displayName}</span>
                  {roleLabel ? <span className="text-brand-text-muted">{roleLabel}</span> : null}
                </span>
                <form action={signOutAction}>
                  <input type="hidden" name="locale" value={locale} />
                  <button type="submit" className="text-sm underline">
                    {t("signOut")}
                  </button>
                </form>
              </div>
            ) : (
              <Link href="/login" className="text-sm">
                {t("navSignIn")}
              </Link>
            )}
            <LanguageSwitcher />
          </div>
        </header>

        <div className="border-b border-brand-border bg-brand-white px-4 py-3 md:hidden">
          <CockpitNav sections={sections} label={t("navLabel")} />
        </div>

        <main className="mx-auto grid w-full max-w-6xl content-start gap-8 px-4 py-6 md:px-8">
          <p className="m-0 flex w-fit items-center gap-2 rounded-full border border-brand-border bg-brand-lavender px-4 py-1 text-sm text-brand-purple">
            <HandHeart size={16} aria-hidden="true" />
            {t("infoPill")}
          </p>
          {children}
        </main>
      </div>
    </div>
  );
}
