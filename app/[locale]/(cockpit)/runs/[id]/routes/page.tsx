import { can, requireStaff } from "@/features/auth";
import { RouteBuilderScreen } from "@/features/payout-runs";

export default async function RouteBuilderPage({ params, searchParams }: { params: Promise<{ locale: string; id: string }>; searchParams: Promise<{ notice?: string | string[] }> }) {
  const { locale, id } = await params;
  const staff = await requireStaff(locale, `/runs/${id}/routes`, "plan");
  const { notice } = await searchParams;
  return <RouteBuilderScreen locale={locale} fundraiserId={staff.fundraiserId} id={id} canConnect={can(staff.role, "manage_payment_settings")} notice={typeof notice === "string" ? notice : undefined} />;
}
