import { getTranslations } from "next-intl/server";
import { Link } from "@/i18n/routing";
import { hasRole } from "./accounts";
import { signOutAction } from "./actions";
import { getCurrentUser } from "./current-user";

/** Header navigation: what the signed-in user may open, and sign in or out. */
export async function UserMenu({ locale }: { locale: string }) {
  const t = await getTranslations({ locale, namespace: "Access" });
  const user = await getCurrentUser();
  return (
    <nav aria-label={t("navLabel")} className="flex flex-wrap items-center gap-4 text-sm">
      {hasRole(user, "planner") ? <Link href="/planner">{t("navPlanner")}</Link> : null}
      {hasRole(user, "planner") ? <Link href="/runs">{t("navRuns")}</Link> : null}
      {hasRole(user, "recipient") ? <Link href="/my-payouts">{t("navMyPayouts")}</Link> : null}
      <Link href="/settings/payments">{t("navSettings")}</Link>
      {user ? (
        <form action={signOutAction} className="flex items-center gap-2">
          <input type="hidden" name="locale" value={locale} />
          <span className="oc-muted">{user.displayName}</span>
          <button type="submit" className="underline">
            {t("signOut")}
          </button>
        </form>
      ) : (
        <Link href="/login">{t("signIn")}</Link>
      )}
    </nav>
  );
}
