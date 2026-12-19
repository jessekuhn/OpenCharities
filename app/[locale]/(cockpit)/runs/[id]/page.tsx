import { can, requireStaff } from "@/features/auth";
import { RunDetailScreen } from "@/features/payout-runs";

export default async function RunDetailPage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string; id: string }>;
  searchParams: Promise<{ notice?: string | string[] }>;
}) {
  const { locale, id } = await params;
  const staff = await requireStaff(locale, `/runs/${id}`);
  const { notice } = await searchParams;
  return <RunDetailScreen locale={locale} fundraiserId={staff.fundraiserId} canPayOut={can(staff.role, "pay_out")} canPlan={can(staff.role, "plan")} id={id} notice={typeof notice === "string" ? notice : undefined} />;
}
