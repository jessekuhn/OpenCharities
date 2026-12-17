import { requireStaff } from "@/features/auth";
import { TeamScreen } from "@/features/team";

export default async function TeamPage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string }>;
  searchParams: Promise<{ notice?: string | string[] }>;
}) {
  const { locale } = await params;
  const staff = await requireStaff(locale, "/team", "manage_team");
  const { notice } = await searchParams;
  return <TeamScreen locale={locale} staff={staff} notice={typeof notice === "string" ? notice : undefined} />;
}
