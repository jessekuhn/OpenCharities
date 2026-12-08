"use client";

import { Ban, CircleCheck } from "lucide-react";
import { useFormatter, useTranslations } from "next-intl";
import { useActionState } from "react";
import { Button, Input } from "@/components/brand";
import { topUpAction } from "./actions";
import { DEFAULT_TOP_UP_EUROS } from "./ledger";
import { INITIAL_TOP_UP_STATE } from "./state";

/** US-02: simulated top-up of the pot (test mode only, no real money). */
export function TopUpForm() {
  const t = useTranslations("Pot");
  const format = useFormatter();
  const [state, formAction, pending] = useActionState(topUpAction, INITIAL_TOP_UP_STATE);

  return (
    <form action={formAction} className="grid gap-4">
      <Input
        id="topup-amount"
        name="amount"
        inputMode="decimal"
        autoComplete="off"
        required
        label={t("amountLabel")}
        hint={t("amountHint")}
        defaultValue={state.status === "refused" ? state.amount : DEFAULT_TOP_UP_EUROS}
      />
      <div>
        <Button type="submit" disabled={pending} aria-busy={pending || undefined}>
          {pending ? t("toppingUp") : t("topUp")}
        </Button>
      </div>
      {state.status === "refused" ? (
        <div role="alert" className="oc-alert" data-testid="top-up-refused">
          <Ban size={20} aria-hidden="true" className="oc-alert-icon" />
          <span>{t(`problems.${state.problem}`)}</span>
        </div>
      ) : null}
      {state.status === "added" ? (
        <div role="status" className="oc-alert" data-tone="success" data-testid="top-up-added">
          <CircleCheck size={20} aria-hidden="true" className="oc-alert-icon" />
          <span>
            {t("added", {
              amount: format.number(state.amountCents / 100, { style: "currency", currency: "EUR" }),
              reference: state.reference,
            })}
          </span>
        </div>
      ) : null}
    </form>
  );
}
