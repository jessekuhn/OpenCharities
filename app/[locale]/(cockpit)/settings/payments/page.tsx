import { requireStaff } from "@/features/auth";
import { PaymentSettingsScreen } from "@/features/payment-settings";

export default async function PaymentSettingsPage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string }>;
  searchParams: Promise<{ notice?: string | string[]; name?: string | string[] }>;
}) {
  const { locale } = await params;
  const { notice, name } = await searchParams;
  const staff = await requireStaff(locale, "/settings/payments", "manage_payment_settings");
  return <PaymentSettingsScreen locale={locale} fundraiserId={staff.fundraiserId} notice={typeof notice === "string" ? notice : undefined} noticeProvider={typeof name === "string" ? name : undefined} />;
}
