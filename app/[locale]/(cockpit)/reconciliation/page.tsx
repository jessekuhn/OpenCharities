import { ReconciliationScreen } from "@/features/reconciliation";

export const dynamic = "force-dynamic";

export default async function ReconciliationPage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  return <ReconciliationScreen locale={locale} />;
}
