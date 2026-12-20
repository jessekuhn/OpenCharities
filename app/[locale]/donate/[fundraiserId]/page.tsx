import { DonateScreen } from "@/features/donations";

/** US-15: public on purpose (donors have no account). Simulated payment only. */
export default async function DonatePage({ params }: { params: Promise<{ locale: string; fundraiserId: string }> }) {
  const { locale, fundraiserId } = await params;
  return <DonateScreen locale={locale} fundraiserId={fundraiserId} />;
}
