import { DashboardScreen } from "@/features/cockpit";

export const dynamic = "force-dynamic";

export default async function DashboardPage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  return <DashboardScreen locale={locale} />;
}
