import { requireStaff } from "@/features/auth";
import { RunsScreen } from "@/features/payout-runs";

export default async function RunsPage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  const staff = await requireStaff(locale, "/runs");
  return <RunsScreen locale={locale} fundraiserId={staff.fundraiserId} />;
}
