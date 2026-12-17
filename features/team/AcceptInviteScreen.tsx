import { connection } from "next/server";
import { getTranslations } from "next-intl/server";
import { Card, Wordmark } from "@/components/brand";
import { fundraiserName, getTeamRepository } from "@/features/auth";
import { Link } from "@/i18n/routing";
import { AcceptInviteForm } from "./AcceptInviteForm";

/** US-33: the invited person opens the link, sees workspace and role, and picks a password. */
export async function AcceptInviteScreen({ locale, token }: { locale: string; token: string }) {
  await connection();
  const t = await getTranslations({ locale, namespace: "Invite" });
  const tTeam = await getTranslations({ locale, namespace: "Team" });
  const member = await getTeamRepository().findInvite(token, new Date());
  return (
    <main className="mx-auto grid w-full max-w-md content-start gap-6 px-4 py-12">
      <Wordmark />
      {member ? (
        <>
          <section className="grid gap-2">
            <h1>{t("title", { fundraiser: fundraiserName(member.fundraiserId) })}</h1>
            <p className="oc-lead m-0" data-testid="invite-role">
              {t("lead", { name: member.name, role: tTeam(`roles.${member.role}`) })}
            </p>
            <p className="oc-muted m-0 text-sm">{tTeam(`roleDescriptions.${member.role}`)}</p>
          </section>
          <Card className="grid gap-4">
            <p className="m-0 text-sm">{t("signInWith", { email: member.email })}</p>
            <AcceptInviteForm token={token} email={member.email} />
          </Card>
        </>
      ) : (
        <section className="grid gap-3">
          <h1>{t("invalidTitle")}</h1>
          <p className="oc-lead m-0" data-testid="invite-invalid">
            {t("invalidText")}
          </p>
          <Link href="/sign-in">{t("toSignIn")}</Link>
        </section>
      )}
    </main>
  );
}
