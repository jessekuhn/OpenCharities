import { getCurrentStaff, safeNextPath, SignInScreen } from "@/features/auth";
import { redirect } from "@/i18n/routing";

export default async function SignInPage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string }>;
  searchParams: Promise<{ next?: string | string[] }>;
}) {
  const { locale } = await params;
  const { next } = await searchParams;
  const target = safeNextPath(next);
  if (await getCurrentStaff()) return redirect({ href: target, locale });
  return (
    <SignInScreen
      locale={locale}
      next={target}
      wasSentHere={typeof next === "string"}
    />
  );
}
