"use client";

import { Ban } from "lucide-react";
import { useTranslations } from "next-intl";
import { useActionState } from "react";
import { Button, Input } from "@/components/brand";
import { acceptInviteAction } from "./accept-actions";
import { INITIAL_ACCEPT_STATE } from "./state";

export function AcceptInviteForm({ token, email }: { token: string; email: string }) {
  const t = useTranslations("Invite");
  const [state, formAction, pending] = useActionState(acceptInviteAction, INITIAL_ACCEPT_STATE);
  return (
    <form action={formAction} className="grid gap-4">
      <input type="hidden" name="token" value={token} />
      {/* Lets password managers store the new password under the right email. */}
      <input type="email" name="username" value={email} autoComplete="username" readOnly hidden />
      <Input id="accept-password" name="password" type="password" autoComplete="new-password" required label={t("passwordLabel")} hint={t("passwordHint")} />
      <Input id="accept-password-again" name="passwordAgain" type="password" autoComplete="new-password" required label={t("passwordAgainLabel")} />
      <Button type="submit" disabled={pending} aria-busy={pending || undefined} className="w-full">
        {pending ? t("accepting") : t("accept")}
      </Button>
      {state.status === "refused" ? (
        <div role="alert" className="oc-alert" data-testid="accept-refused">
          <Ban size={20} aria-hidden="true" className="oc-alert-icon" />
          <span>{t(`refusals.${state.problem === "password_too_short" || state.problem === "passwords_differ" ? state.problem : "invite_invalid"}`)}</span>
        </div>
      ) : null}
    </form>
  );
}
