"use client";

import { useTranslations } from "next-intl";
import { useMemo, useState } from "react";
import { Input } from "@/components/brand";
import { SubmitButton } from "@/components/forms/SubmitButton";
import { parseAmountCents, parseRecipientIds } from "@/features/payout-planner";

export interface PlannerFieldsProps {
  locale: string;
  defaults: { recipients: string; amount: string; confirmed: boolean };
  knownRecipientIds: string[];
  limits: { maxPayoutCents: number; dailyCapCents: number; confirmAboveCents: number };
  /** Refusals from the last submit, shown at the field until the user edits it. */
  serverErrors: { recipients?: string; amount?: string };
}

/**
 * Recipient and amount fields with feedback while typing: unknown or repeated
 * IDs, an amount above the limits, the run total, and a required confirmation
 * for large runs. The server checks everything again; this only saves a round trip.
 */
export function PlannerFields({ locale, defaults, knownRecipientIds, limits, serverErrors }: PlannerFieldsProps) {
  const t = useTranslations("Planner");
  const [recipients, setRecipients] = useState(defaults.recipients);
  const [amount, setAmount] = useState(defaults.amount);
  const [touched, setTouched] = useState({ recipients: false, amount: false });
  const known = useMemo(() => new Set(knownRecipientIds), [knownRecipientIds]);
  const money = (cents: number) => new Intl.NumberFormat(locale, { style: "currency", currency: "EUR" }).format(cents / 100);

  const ids = parseRecipientIds(recipients);
  const unknown = ids.filter((id) => !known.has(id));
  const repeated = ids.filter((id, i) => ids.indexOf(id) !== i);
  const amountCents = parseAmountCents(amount);
  const total = amountCents !== null ? amountCents * ids.length : null;
  const amountAllowed = amountCents !== null && amountCents <= limits.maxPayoutCents && amountCents <= limits.dailyCapCents;
  // Ask for confirmation only for a run that is otherwise valid, so the tick box never hides a real error.
  const needsConfirmation =
    total !== null && total > limits.confirmAboveCents && amountAllowed && unknown.length === 0 && repeated.length === 0;

  let recipientsError: string | undefined;
  if (touched.recipients) {
    if (unknown.length > 0) recipientsError = t("errors.recipient_unknown", { ids: unknown.join(", ") });
    else if (repeated.length > 0) recipientsError = t("errors.recipient_duplicate", { ids: [...new Set(repeated)].join(", ") });
  } else recipientsError = serverErrors.recipients;

  let amountError: string | undefined;
  if (touched.amount) {
    if (amount.trim() !== "" && amountCents === null) amountError = t("errors.amount_invalid");
    else if (amountCents !== null && amountCents > limits.maxPayoutCents) amountError = t("errors.amount_over_max", { max: money(limits.maxPayoutCents) });
    else if (amountCents !== null && amountCents > limits.dailyCapCents) amountError = t("errors.amount_over_cap", { cap: money(limits.dailyCapCents) });
  } else amountError = serverErrors.amount;

  return (
    <>
      <Input
        id="planner-recipients"
        name="recipients"
        label={t("recipientsLabel")}
        hint={t("recipientsHint")}
        value={recipients}
        onChange={(e) => {
          setRecipients(e.target.value);
          setTouched((s) => ({ ...s, recipients: true }));
        }}
        error={recipientsError}
        autoComplete="off"
        required
      />
      <Input
        id="planner-amount"
        name="amount"
        label={t("amountLabel")}
        hint={t("amountLimitHint", { max: money(limits.maxPayoutCents), cap: money(limits.dailyCapCents) })}
        value={amount}
        onChange={(e) => {
          setAmount(e.target.value);
          setTouched((s) => ({ ...s, amount: true }));
        }}
        error={amountError}
        inputMode="decimal"
        autoComplete="off"
        required
      />

      <p className="m-0 text-sm" aria-live="polite">
        {total !== null && ids.length > 0
          ? t("liveSummary", { count: ids.length, amount: money(amountCents ?? 0), total: money(total) })
          : t("liveSummaryEmpty")}
      </p>

      {needsConfirmation ? (
        <div className="flex items-start gap-3 rounded-xl border border-brand-border bg-brand-yellow p-4">
          <input
            id="planner-confirm"
            name="confirmLarge"
            type="checkbox"
            defaultChecked={defaults.confirmed}
            required
            className="mt-1 h-5 w-5 shrink-0"
          />
          <label htmlFor="planner-confirm">
            {t("confirmLarge", { total: money(total), threshold: money(limits.confirmAboveCents) })}
          </label>
        </div>
      ) : null}

      <div>
        <SubmitButton pendingLabel={t("submitPending")}>{t("submit")}</SubmitButton>
      </div>
    </>
  );
}
