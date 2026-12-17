import { requireStaff } from "@/features/auth";
import { RunDetailScreen } from "@/features/payout-runs";

export default async function RunDetailPage({ params }: { params: Promise<{ locale: string; id: string }> }) {
  const { locale, id } = await params;
  const staff = await requireStaff(locale, `/runs/${id}`);
  return <RunDetailScreen locale={locale} fundraiserId={staff.fundraiserId} id={id} />;
}
