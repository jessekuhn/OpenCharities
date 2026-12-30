import { requireStaff } from "@/features/auth";
import { ProviderOnboardingScreen } from "@/features/payment-settings";

export default async function ProviderOnboardingPage({ params, searchParams }: { params: Promise<{ locale: string; provider: string }>; searchParams: Promise<{ from?: string | string[] }> }) {
  const { locale, provider } = await params;
  const { from } = await searchParams;
  const staff = await requireStaff(locale, `/settings/payments/connect/${provider}`, "manage_payment_settings");
  return <ProviderOnboardingScreen locale={locale} fundraiserId={staff.fundraiserId} providerId={provider} returnTo={typeof from === "string" ? from : undefined} />;
}
