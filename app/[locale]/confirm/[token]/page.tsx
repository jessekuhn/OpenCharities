import { ConfirmLinkScreen } from "@/features/confirm-receipt";

/** US-13: public on purpose (recipients have no account); the token is the proof. */
export default async function ConfirmLinkPage({ params }: { params: Promise<{ locale: string; token: string }> }) {
  const { locale, token } = await params;
  return <ConfirmLinkScreen locale={locale} token={token} />;
}
