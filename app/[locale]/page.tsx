import { redirect } from "@/i18n/routing";

/** The module is the app: /en opens the workspace overview (sign-in first if needed). */
export default async function LocaleHome({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  return redirect({ href: "/overview", locale });
}
