import { RunsListScreen } from "@/features/payout-runs";

export const dynamic = "force-dynamic";

export default async function RunsPage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  return <RunsListScreen locale={locale} />;
}
