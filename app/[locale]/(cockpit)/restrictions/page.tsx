import { can, requireStaff } from "@/features/auth";
import { RestrictionsScreen } from "@/features/restrictions";

export default async function RestrictionsPage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string }>;
  searchParams: Promise<{ notice?: string | string[] }>;
}) {
  const { locale } = await params;
  const staff = await requireStaff(locale, "/restrictions");
  const { notice } = await searchParams;
  return (
    <RestrictionsScreen
      locale={locale}
      fundraiserId={staff.fundraiserId}
      canEdit={can(staff.role, "manage_restrictions")}
      notice={typeof notice === "string" ? notice : undefined}
    />
  );
}
