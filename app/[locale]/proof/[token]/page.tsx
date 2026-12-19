import { ProofScreen } from "@/features/proof";

/** US-14: public on purpose (donors have no account); the token is the access. Read-only, no actions. */
export default async function ProofPage({ params }: { params: Promise<{ locale: string; token: string }> }) {
  const { locale, token } = await params;
  return <ProofScreen locale={locale} token={token} />;
}
