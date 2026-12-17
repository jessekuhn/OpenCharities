"use client";

import { Ban } from "lucide-react";
import { useFormatter, useTranslations } from "next-intl";
import { useActionState } from "react";
import { Button, Input } from "@/components/brand";
import { createRunAction } from "./actions";
import { INITIAL_CREATE_RUN_STATE } from "./state";

export interface RecipientOption {
  id: string;
  name: string;
  detail: string;
  /** US-05: lists that would block this payout, e.g. "Not verified, Legal list"; empty when clear. */
  blockedBy: string;
}

/** US-04: choose recipients and an amount each; one click plans all payouts. */
export function CreateRunForm({ recipients }: { recipients: RecipientOption[] }) {
  const t = useTranslations("Runs");
  const format = useFormatter();
  const [state, formAction, pending] = useActionState(createRunAction, INITIAL_CREATE_RUN_STATE);
  const chosen = state.status === "refused" ? new Set(state.recipientIds) : null; // null: all ticked
  const euros = (cents: number) => format.number(cents / 100, { style: "currency", currency: "EUR" });

  return (
    <form action={formAction} className="grid gap-4">
      <fieldset className="m-0 grid gap-1 border-0 p-0">
        <legend className="mb-1 text-sm font-semibold">{t("recipientsLegend", { count: recipients.length })}</legend>
        {recipients.map((r) => (
          <label key={r.id} className="oc-choice">
            <input
              key={state.status === "refused" ? `${r.id}-${state.recipientIds.join()}` : r.id}
              type="checkbox"
              name="recipientId"
              value={r.id}
              defaultChecked={chosen ? chosen.has(r.id) : true}
            />
            <span>
              {r.name} <span className="oc-muted text-sm">· {r.detail}</span>
              {r.blockedBy ? (
                <span className="oc-badge ml-2" data-tone="risk" data-testid={`will-block-${r.name}`}>
                  {t("willBeBlocked", { lists: r.blockedBy })}
                </span>
              ) : null}
            </span>
          </label>
        ))}
      </fieldset>
      <Input
        id="run-amount"
        name="amount"
        inputMode="decimal"
        autoComplete="off"
        required
        label={t("amountLabel")}
        hint={t("amountHint")}
        defaultValue={state.status === "refused" ? state.amount : "500"}
      />
      <div>
        <Button type="submit" disabled={pending} aria-busy={pending || undefined}>
          {pending ? t("creating") : t("create")}
        </Button>
      </div>
      {state.status === "refused" ? (
        <div role="alert" className="oc-alert" data-testid="run-refused">
          <Ban size={20} aria-hidden="true" className="oc-alert-icon" />
          <span>
            {state.detail?.reason === "above_available"
              ? t("refusals.above_available", {
                  needed: euros(state.detail.neededCents),
                  available: euros(state.detail.availableCents),
                  balance: euros(state.detail.balanceCents),
                  reserved: euros(state.detail.reservedCents),
                })
              : t(`refusals.${state.problem}`)}
          </span>
        </div>
      ) : null}
    </form>
  );
}
