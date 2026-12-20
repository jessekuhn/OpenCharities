import { getTranslations } from "next-intl/server";
import { Card, Wordmark } from "@/components/brand";
import { Link } from "@/i18n/routing";
import { DEMO_ACCOUNTS, fundraiserName } from "./accounts";
import { SignInForm } from "./SignInForm";

/** US-01: sign-in to the fundraiser workspace. `next` is the module path to return to. */
export async function SignInScreen({
  locale,
  next,
  wasSentHere,
}: {
  locale: string;
  next: string;
  wasSentHere: boolean;
}) {
  const t = await getTranslations({ locale, namespace: "Auth" });
  return (
    <main className="mx-auto grid w-full max-w-md content-start gap-6 px-4 py-12">
      <Wordmark />
      <section className="grid gap-2">
        <h1>{t("title")}</h1>
        <p className="oc-lead m-0">{t("lead")}</p>
      </section>
      {wasSentHere ? (
        <p
          role="status"
          className="oc-alert"
          data-tone="info"
          data-testid="sign-in-required"
        >
          {t("required")}
        </p>
      ) : null}
      <Card className="grid gap-4">
        <SignInForm next={next} />
      </Card>
      <p className="m-0 text-sm">
        {t("newHere")} <Link href="/register">{t("register")}</Link>
      </p>
      <Card accent="yellow" className="grid gap-2" data-testid="demo-accounts">
        <h2 className="text-base">{t("demoTitle")}</h2>
        <p className="m-0 text-sm">{t("demoText")}</p>
        <ul className="m-0 grid gap-1 pl-5 text-sm">
          {DEMO_ACCOUNTS.map((a) => (
            <li key={a.id}>
              {fundraiserName(a.fundraiserId)}: <code>{a.email}</code> /{" "}
              <code>{a.demoPassword}</code>
            </li>
          ))}
        </ul>
      </Card>
    </main>
  );
}
