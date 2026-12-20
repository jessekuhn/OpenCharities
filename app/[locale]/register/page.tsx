import { getCurrentStaff } from "@/features/auth";
import { RegisterScreen } from "@/features/registration";
import { redirect } from "@/i18n/routing";

export default async function RegisterPage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  if (await getCurrentStaff()) return redirect({ href: "/overview", locale });
  return <RegisterScreen locale={locale} />;
}
