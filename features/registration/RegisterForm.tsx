"use client";

import { Ban } from "lucide-react";
import { useTranslations } from "next-intl";
import { useActionState } from "react";
import { Button, Input } from "@/components/brand";
import { registerAction } from "./actions";
import { INITIAL_REGISTRATION_STATE, MAX_WORKSPACE_NAME } from "./state";

/** US-21: register an organization, or yourself for a project. */
export function RegisterForm() {
  const t = useTranslations("Register");
  const [state, formAction, pending] = useActionState(registerAction, INITIAL_REGISTRATION_STATE);
  const v = state.status === "refused" ? state.values : undefined;
  return (
    // React clears the form after each attempt; the key and defaults bring back what was typed (not the passwords).
    <form key={JSON.stringify(v ?? {})} action={formAction} className="grid gap-5">
      <fieldset className="grid gap-2">
        <legend className="mb-1 font-semibold">{t("kindLabel")}</legend>
        {(["organization", "individual"] as const).map((k) => (
          <label key={k} className="flex items-start gap-2">
            <input type="radio" name="kind" value={k} defaultChecked={(v?.kind ?? "organization") === k} className="mt-1" />
            <span>
              {t(`kinds.${k}`)}
              <span className="oc-muted block text-sm">{t(`kindHints.${k}`)}</span>
            </span>
          </label>
        ))}
      </fieldset>
      <Input id="rg-workspace" name="workspace" required maxLength={MAX_WORKSPACE_NAME} label={t("workspaceLabel")} hint={t("workspaceHint")} defaultValue={v?.workspace} />
      <Input id="rg-name" name="name" required autoComplete="name" label={t("nameLabel")} defaultValue={v?.name} />
      <Input id="rg-email" name="email" type="email" required autoComplete="username" label={t("emailLabel")} defaultValue={v?.email} />
      <Input id="rg-password" name="password" type="password" required autoComplete="new-password" label={t("passwordLabel")} hint={t("passwordHint")} />
      <Input id="rg-password-again" name="passwordAgain" type="password" required autoComplete="new-password" label={t("passwordAgainLabel")} />
      {state.status === "refused" ? (
        <div role="alert" className="oc-alert" data-testid="register-refused">
          <Ban size={20} aria-hidden="true" className="oc-alert-icon" />
          <span>{t(`problems.${state.problem}`)}</span>
        </div>
      ) : null}
      <div>
        <Button type="submit" disabled={pending} aria-busy={pending || undefined}>
          {pending ? t("registering") : t("submit")}
        </Button>
      </div>
    </form>
  );
}
