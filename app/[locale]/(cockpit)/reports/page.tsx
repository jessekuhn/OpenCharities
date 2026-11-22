import { ReportListScreen } from "@/features/closing-report";

export const dynamic = "force-dynamic";

export default async function ReportsPage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  return <ReportListScreen locale={locale} />;
}
