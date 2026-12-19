import { can, requireStaff } from "@/features/auth";
import { RecipientEditScreen } from "@/features/recipients";

export default async function RecipientEditPage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string; id: string }>;
  searchParams: Promise<{ notice?: string }>;
}) {
  const { locale, id } = await params;
  const { notice } = await searchParams;
  const staff = await requireStaff(locale, `/recipients/${id}`);
  return <RecipientEditScreen locale={locale} fundraiserId={staff.fundraiserId} id={id} notice={notice} canVerify={can(staff.role, "verify_recipients")} canRestrict={can(staff.role, "manage_restrictions")} />;
}
