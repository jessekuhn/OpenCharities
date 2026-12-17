import { requireStaff } from "@/features/auth";
import { PaymentSettingsScreen } from "@/features/payment-settings";

export default async function PaymentSettingsPage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  const staff = await requireStaff(locale, "/settings/payments", "manage_payment_settings");
  return <PaymentSettingsScreen locale={locale} fundraiserId={staff.fundraiserId} />;
}
