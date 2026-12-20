import type { Metadata } from "next";
import { ProofScreen } from "@/features/proof";

// US-17: a shared link is for the people it is shared with, not for search engines.
export const metadata: Metadata = { robots: { index: false, follow: false }, referrer: "no-referrer" };

/** US-14, US-17: public on purpose (no account, no login prompt); the token is the access. Read-only: no forms, no actions. */
export default async function ProofPage({ params }: { params: Promise<{ locale: string; token: string }> }) {
  const { locale, token } = await params;
  return <ProofScreen locale={locale} token={token} />;
}
