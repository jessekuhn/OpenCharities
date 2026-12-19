import { can, requireStaff } from "@/features/auth";
import { RecipientsScreen } from "@/features/recipients";

export default async function RecipientsPage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string }>;
  searchParams: Promise<{ notice?: string }>;
}) {
  const { locale } = await params;
  const staff = await requireStaff(locale, "/recipients");
  const { notice } = await searchParams;
  return <RecipientsScreen locale={locale} fundraiserId={staff.fundraiserId} notice={notice} canVerify={can(staff.role, "verify_recipients")} />;
}
