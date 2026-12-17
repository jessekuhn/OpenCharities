import { requireStaff } from "@/features/auth";
import { OverviewScreen } from "@/features/cockpit";

export default async function OverviewPage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string }>;
  searchParams: Promise<{ denied?: string | string[] }>;
}) {
  const { locale } = await params;
  const staff = await requireStaff(locale, "/overview");
  const { denied } = await searchParams;
  return <OverviewScreen locale={locale} fundraiserId={staff.fundraiserId} denied={typeof denied === "string" ? denied : undefined} />;
}
