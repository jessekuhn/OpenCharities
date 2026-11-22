import { OnboardingDetailScreen } from "@/features/ngo-onboarding";

export const dynamic = "force-dynamic";

function first(value: string | string[] | undefined): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}

export default async function OnboardingDetailPage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string; ngoId: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { locale, ngoId } = await params;
  const q = await searchParams;
  return <OnboardingDetailScreen locale={locale} ngoId={decodeURIComponent(ngoId)} result={first(q.result)} />;
}
