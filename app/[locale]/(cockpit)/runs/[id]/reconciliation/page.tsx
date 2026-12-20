import { can, requireStaff } from "@/features/auth";
import { ReconciliationScreen } from "@/features/payout-runs";

export default async function ReconciliationPage({ params, searchParams }: { params: Promise<{ locale: string; id: string }>; searchParams: Promise<{ notice?: string | string[] }> }) {
  const { locale, id } = await params;
  const staff = await requireStaff(locale, `/runs/${id}/reconciliation`);
  const { notice } = await searchParams;
  return <ReconciliationScreen locale={locale} fundraiserId={staff.fundraiserId} id={id} canPayOut={can(staff.role, "pay_out")} notice={typeof notice === "string" ? notice : undefined} />;
}
