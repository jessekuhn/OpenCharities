"use client";

import { useTranslations } from "next-intl";
import { useActionState } from "react";
import { Button } from "@/components/brand";
import { confirmByLinkAction } from "./actions";
import { ReceiptResult } from "./ReceiptResult";
import { INITIAL_CONFIRM_STATE } from "./state";

/** US-13: the recipient's one step after opening the link. */
export function ConfirmButton({ token }: { token: string }) {
  const t = useTranslations("Confirm");
  const [state, formAction, pending] = useActionState(confirmByLinkAction, INITIAL_CONFIRM_STATE);
  if (state.status !== "idle") return <ReceiptResult state={state} />;
  return (
    <form action={formAction}>
      <input type="hidden" name="token" value={token} />
      <Button type="submit" disabled={pending} aria-busy={pending || undefined} className="w-full">
        {pending ? t("confirming") : t("confirm")}
      </Button>
    </form>
  );
}
