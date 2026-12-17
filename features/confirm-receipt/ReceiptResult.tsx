"use client";

import { CircleCheck, Info, SearchX } from "lucide-react";
import { useFormatter, useTranslations } from "next-intl";
import type { ConfirmState } from "./state";

/** The outcome of a confirmation, in plain words. Renders nothing while idle. */
export function ReceiptResult({ state }: { state: ConfirmState }) {
  const t = useTranslations("Confirm");
  const format = useFormatter();
  if (state.status === "idle") return null;
  if (state.status === "code_missing" || state.status === "not_found") {
    return (
      <div role="alert" className="oc-alert" data-testid="confirm-not-found">
        <SearchX size={20} aria-hidden="true" className="oc-alert-icon" />
        <span>{state.status === "code_missing" ? t("codeMissing") : t("notFound")}</span>
      </div>
    );
  }
  const { receipt } = state;
  const values = {
    amount: format.number(receipt.amountCents / 100, { style: "currency", currency: "EUR" }),
    fundraiser: receipt.fundraiser,
    reference: receipt.reference,
    at: format.dateTime(new Date(receipt.confirmedAt), { dateStyle: "medium", timeStyle: "short" }),
  };
  return state.status === "confirmed" ? (
    <div role="status" className="oc-alert" data-tone="success" data-testid="confirm-done">
      <CircleCheck size={20} aria-hidden="true" className="oc-alert-icon" />
      <span>{t("confirmed", values)}</span>
    </div>
  ) : (
    <div role="status" className="oc-alert" data-tone="info" data-testid="confirm-already">
      <Info size={20} aria-hidden="true" className="oc-alert-icon" />
      <span>{t("alreadyConfirmed", values)}</span>
    </div>
  );
}
