import { ClosingReportScreen } from "@/features/closing-report";

export const dynamic = "force-dynamic";

export default async function ReportPage({ params }: { params: Promise<{ locale: string; id: string }> }) {
  const { locale, id } = await params;
  return <ClosingReportScreen locale={locale} id={decodeURIComponent(id)} />;
}
