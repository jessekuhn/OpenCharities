"use client";

import { Ban, CircleCheck } from "lucide-react";
import { useFormatter, useTranslations } from "next-intl";
import { useActionState } from "react";
import { Button, Input } from "@/components/brand";
import { Link } from "@/i18n/routing";
import { donateAction } from "./actions";
import { INITIAL_DONATE_STATE } from "./state";

/** US-15: give to a fundraiser's pot (simulated payment) and get a private link to follow the gift. */
export function DonateForm({ fundraiserId }: { fundraiserId: string }) {
  const t = useTranslations("Donate");
  const format = useFormatter();
  const [state, formAction, pending] = useActionState(donateAction.bind(null, fundraiserId), INITIAL_DONATE_STATE);

  if (state.status === "donated") {
    return (
      <div role="status" className="oc-alert" data-tone="success" data-testid="donated">
        <CircleCheck size={20} aria-hidden="true" className="oc-alert-icon" />
        <div className="grid gap-2">
          <span>{t("thanks", { amount: format.number(state.amountCents / 100, { style: "currency", currency: "EUR" }), reference: state.reference })}</span>
          <span className="text-sm">{t("receipt")}</span>
          <Link href={`/donation/${state.token}`} data-testid="donation-link">
            {t("follow")}
          </Link>
        </div>
      </div>
    );
  }
  return (
    <form action={formAction} className="grid gap-4">
      <Input id="d-amount" name="amount" inputMode="decimal" autoComplete="off" required label={t("amountLabel")} defaultValue={state.status === "refused" ? state.amount : "50"} />
      <Input id="d-name" name="name" maxLength={80} label={t("nameLabel")} hint={t("nameHint")} defaultValue={state.status === "refused" ? state.name : ""} />
      <div>
        <Button type="submit" disabled={pending} aria-busy={pending || undefined}>
          {t("donate")}
        </Button>
      </div>
      {state.status === "refused" ? (
        <div role="alert" className="oc-alert" data-testid="donate-refused">
          <Ban size={20} aria-hidden="true" className="oc-alert-icon" />
          <span>{t(`problems.${state.problem}`)}</span>
        </div>
      ) : null}
    </form>
  );
}
