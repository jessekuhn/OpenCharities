import { getTranslations } from "next-intl/server";
import { Card, Input } from "@/components/brand";
import { SubmitButton } from "@/components/forms/SubmitButton";
import { signInAction } from "./actions";
import { safeNextPath } from "./session";

export async function LoginScreen({ locale, next, error }: { locale: string; next?: string; error?: string }) {
  const t = await getTranslations({ locale, namespace: "Access" });
  const pending = await getTranslations({ locale, namespace: "Pending" });
  return (
    <div className="grid max-w-xl gap-6 pt-6">
      <h1>{t("loginTitle")}</h1>
      <p className="oc-lead m-0">{t("loginLead")}</p>
      {error ? (
        <Card accent="yellow" role="alert">
          {t("loginError")}
        </Card>
      ) : null}
      <Card className="grid gap-5">
        <form action={signInAction} className="grid gap-5">
          <input type="hidden" name="locale" value={locale} />
          <input type="hidden" name="next" value={safeNextPath(next, "")} />
          <Input id="login-email" name="email" type="email" label={t("email")} autoComplete="username" required />
          <Input id="login-password" name="password" type="password" label={t("password")} autoComplete="current-password" required />
          <div>
            <SubmitButton pendingLabel={pending("signingIn")}>{t("signIn")}</SubmitButton>
          </div>
        </form>
        <p className="oc-muted m-0">{t("testAccountsHint")}</p>
      </Card>
    </div>
  );
}

/** Shown instead of a screen when the visitor is not allowed to act there. */
export async function LoginWall({ locale, next, signedIn }: { locale: string; next: string; signedIn: boolean }) {
  const t = await getTranslations({ locale, namespace: "Access" });
  return (
    <Card accent="yellow" role="alert" className="grid gap-3">
      <h2>{signedIn ? t("deniedTitle") : t("wallTitle")}</h2>
      <p className="m-0">{signedIn ? t("deniedText") : t("wallText")}</p>
      <div>
        <a href={`/${locale}/login?next=${encodeURIComponent(next)}`} className="oc-btn">
          {t("signIn")}
        </a>
      </div>
    </Card>
  );
}
