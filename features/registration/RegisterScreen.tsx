import { getTranslations } from "next-intl/server";
import { Card, Wordmark } from "@/components/brand";
import { Link } from "@/i18n/routing";
import { RegisterForm } from "./RegisterForm";

/** US-21: public registration page. */
export async function RegisterScreen({ locale }: { locale: string }) {
  const t = await getTranslations({ locale, namespace: "Register" });
  return (
    <main className="mx-auto grid w-full max-w-md content-start gap-6 px-4 py-12">
      <Wordmark />
      <section className="grid gap-2">
        <h1>{t("title")}</h1>
        <p className="oc-lead m-0">{t("lead")}</p>
      </section>
      <Card className="grid gap-4">
        <RegisterForm />
      </Card>
      <p className="m-0 text-sm">
        <Link href="/sign-in">{t("haveAccount")}</Link>
      </p>
    </main>
  );
}
