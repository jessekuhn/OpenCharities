import { OverviewScreen } from "@/features/cockpit";

export default async function OverviewPage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  return <OverviewScreen locale={locale} />;
}
