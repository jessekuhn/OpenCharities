import { PaymentSettingsScreen } from "@/features/payment-settings";

export default async function PaymentSettingsPage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  return <PaymentSettingsScreen locale={locale} />;
}
