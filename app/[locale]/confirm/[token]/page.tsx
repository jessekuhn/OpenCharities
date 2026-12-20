import { ConfirmLinkScreen } from "@/features/confirm-receipt";

/** US-13: public on purpose (recipients have no account); the token is the proof. US-29: proof uploads. */
export default async function ConfirmLinkPage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string; token: string }>;
  searchParams: Promise<{ notice?: string | string[] }>;
}) {
  const { locale, token } = await params;
  const { notice } = await searchParams;
  return <ConfirmLinkScreen locale={locale} token={token} notice={typeof notice === "string" ? notice : undefined} />;
}
