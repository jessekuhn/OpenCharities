"use client";

import { Ban } from "lucide-react";
import { useTranslations } from "next-intl";
import { useActionState } from "react";
import { Button, Input } from "@/components/brand";
import { signInAction } from "./actions";
import { INITIAL_SIGN_IN_STATE } from "./state";

export function SignInForm({ next }: { next: string }) {
  const t = useTranslations("Auth");
  const [state, formAction, pending] = useActionState(
    signInAction,
    INITIAL_SIGN_IN_STATE,
  );

  return (
    <form action={formAction} className="grid gap-5">
      <input type="hidden" name="next" value={next} />
      <Input
        id="si-email"
        name="email"
        type="email"
        autoComplete="username"
        required
        label={t("emailLabel")}
        // React clears the form after each attempt; keep the e-mail so only the password is retyped.
        defaultValue={state.status === "refused" ? state.email : undefined}
      />
      <Input
        id="si-password"
        name="password"
        type="password"
        autoComplete="current-password"
        required
        label={t("passwordLabel")}
      />
      {state.status === "refused" ? (
        <div role="alert" className="oc-alert" data-testid="sign-in-refused">
          <Ban size={20} aria-hidden="true" className="oc-alert-icon" />
          <span>{t("refused")}</span>
        </div>
      ) : null}
      <div>
        <Button
          type="submit"
          disabled={pending}
          aria-busy={pending || undefined}
        >
          {pending ? t("signingIn") : t("signIn")}
        </Button>
      </div>
    </form>
  );
}
