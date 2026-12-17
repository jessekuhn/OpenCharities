"use client";

import { useTranslations } from "next-intl";
import { useActionState } from "react";
import { Button, Input } from "@/components/brand";
import { confirmByCodeAction } from "./actions";
import { ReceiptResult } from "./ReceiptResult";
import { INITIAL_CONFIRM_STATE } from "./state";

/** US-13: for recipients who cannot open links: type the code from the SMS. */
export function CodeForm() {
  const t = useTranslations("Confirm");
  const [state, formAction, pending] = useActionState(confirmByCodeAction, INITIAL_CONFIRM_STATE);
  if (state.status === "confirmed" || state.status === "already_confirmed") return <ReceiptResult state={state} />;
  return (
    <form action={formAction} className="grid gap-4">
      <Input
        id="confirm-code"
        name="code"
        label={t("codeLabel")}
        hint={t("codeHint")}
        autoComplete="one-time-code"
        autoCapitalize="characters"
        spellCheck={false}
        defaultValue={state.status === "not_found" ? state.code : ""}
      />
      <Button type="submit" disabled={pending} aria-busy={pending || undefined} className="w-full">
        {pending ? t("confirming") : t("confirm")}
      </Button>
      <ReceiptResult state={state} />
    </form>
  );
}
