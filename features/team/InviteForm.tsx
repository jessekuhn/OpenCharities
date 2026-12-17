"use client";

import { Ban, Mail } from "lucide-react";
import { useTranslations } from "next-intl";
import { useActionState } from "react";
import { Button, Input } from "@/components/brand";
import { inviteAction } from "./actions";
import { RoleSelect } from "./RoleSelect";
import { INITIAL_INVITE_STATE } from "./state";

/** US-33: invite by name, email and role; the invitation email is simulated on screen. */
export function InviteForm() {
  const t = useTranslations("Team");
  const [state, formAction, pending] = useActionState(inviteAction, INITIAL_INVITE_STATE);
  const refused = state.status === "refused" ? state : null;
  return (
    <div className="grid gap-4">
      <form action={formAction} className="grid gap-4" key={state.status === "invited" ? state.link : "form"}>
        <Input id="invite-name" name="name" label={t("nameLabel")} autoComplete="off" required defaultValue={refused?.name ?? ""} />
        <Input id="invite-email" name="email" type="email" label={t("emailLabel")} autoComplete="off" required defaultValue={refused?.email ?? ""} />
        <div className="oc-field">
          <label htmlFor="invite-role">{t("roleLabel")}</label>
          <RoleSelect id="invite-role" defaultValue={refused?.role ?? "planner"} label={t("roleLabel")} />
          <span className="oc-hint">{t("roleHint")}</span>
        </div>
        <div>
          <Button type="submit" disabled={pending} aria-busy={pending || undefined}>
            {pending ? t("inviting") : t("invite")}
          </Button>
        </div>
      </form>
      {refused ? (
        <div role="alert" className="oc-alert" data-testid="invite-refused">
          <Ban size={20} aria-hidden="true" className="oc-alert-icon" />
          <span>{t(`refusals.${refused.problem}`)}</span>
        </div>
      ) : null}
      {state.status === "invited" ? (
        <div role="status" className="oc-alert" data-tone="success" data-testid="invite-sent">
          <Mail size={20} aria-hidden="true" className="oc-alert-icon" />
          <div className="grid gap-2">
            <strong>{t("invited", { name: state.name, role: t(`roles.${state.role}`) })}</strong>
            <span className="text-sm">{t("emailSimulated", { email: state.email })}</span>
            <p className="oc-code m-0 text-sm">
              {t("emailBody", { role: t(`roles.${state.role}`) })} <a href={state.link}>{state.link}</a>
            </p>
          </div>
        </div>
      ) : null}
    </div>
  );
}
