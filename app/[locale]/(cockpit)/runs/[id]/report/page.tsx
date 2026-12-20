import { requireStaff } from "@/features/auth";
import { RunReportScreen } from "@/features/payout-runs";

export default async function RunReportPage({ params }: { params: Promise<{ locale: string; id: string }> }) {
  const { locale, id } = await params;
  const staff = await requireStaff(locale, `/runs/${id}/report`);
  return <RunReportScreen locale={locale} fundraiserId={staff.fundraiserId} id={id} />;
}
