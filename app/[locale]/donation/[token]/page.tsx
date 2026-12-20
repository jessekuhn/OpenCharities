import { DonationScreen } from "@/features/donations";

/** US-15: public on purpose; the private link is the donor's access. Read-only. */
export default async function DonationPage({ params }: { params: Promise<{ locale: string; token: string }> }) {
  const { locale, token } = await params;
  return <DonationScreen locale={locale} token={token} />;
}
