import { OnboardingListScreen } from "@/features/ngo-onboarding";

export const dynamic = "force-dynamic";

export default async function OnboardingPage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  return <OnboardingListScreen locale={locale} />;
}
