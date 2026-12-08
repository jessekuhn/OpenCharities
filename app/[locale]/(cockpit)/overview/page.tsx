import { requireStaff } from "@/features/auth";
import { OverviewScreen } from "@/features/cockpit";

export default async function OverviewPage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  const staff = await requireStaff(locale, "/overview");
  return <OverviewScreen locale={locale} fundraiserId={staff.fundraiserId} />;
}
