import { ConfirmCodeScreen } from "@/features/confirm-receipt";

/** US-13: public on purpose (recipients have no account). */
export default async function ConfirmCodePage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  return <ConfirmCodeScreen locale={locale} />;
}
