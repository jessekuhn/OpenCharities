import { can, requireStaff } from "@/features/auth";
import { PotScreen } from "@/features/pot";

export default async function PotPage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string }>;
  searchParams: Promise<{ notice?: string | string[]; ref?: string | string[] }>;
}) {
  const { locale } = await params;
  const staff = await requireStaff(locale, "/pot");
  const { notice, ref } = await searchParams;
  return (
    <PotScreen
      locale={locale}
      fundraiserId={staff.fundraiserId}
      canPayOut={can(staff.role, "pay_out")}
      notice={typeof notice === "string" ? notice : undefined}
      noticeRef={typeof ref === "string" ? ref : undefined}
    />
  );
}
