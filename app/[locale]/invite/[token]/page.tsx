import { AcceptInviteScreen } from "@/features/team";

/** US-33: public on purpose (the invited person has no account yet); the token is the proof. */
export default async function AcceptInvitePage({ params }: { params: Promise<{ locale: string; token: string }> }) {
  const { locale, token } = await params;
  return <AcceptInviteScreen locale={locale} token={token} />;
}
