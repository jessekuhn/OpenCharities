import { PayoutRecordScreen } from "@/features/payout-runs";

export const dynamic = "force-dynamic";

export default async function PayoutPage({ params }: { params: Promise<{ locale: string; reference: string }> }) {
  const { locale, reference } = await params;
  return <PayoutRecordScreen locale={locale} reference={decodeURIComponent(reference)} />;
}
