"use client";

import { Ban, CircleCheck } from "lucide-react";
import { useTranslations } from "next-intl";
import { useActionState, useState } from "react";
import { Button, Input } from "@/components/brand";
import { addRecipientAction, updateRecipientAction } from "./actions";
import type { PayoutMethod, RecipientInput } from "./recipient";
import { INITIAL_RECIPIENT_FORM_STATE } from "./state";

/** US-03: add a recipient, or edit one when `recipient` (with its id) is given. */
export function RecipientForm({ recipient }: { recipient?: RecipientInput & { id: string } }) {
  const t = useTranslations("Recipients");
  const editing = Boolean(recipient);
  const [state, formAction, pending] = useActionState(editing ? updateRecipientAction : addRecipientAction, INITIAL_RECIPIENT_FORM_STATE);
  const values = state.status === "invalid" ? state.values : recipient;
  const [method, setMethod] = useState<PayoutMethod>((values?.method as PayoutMethod) || "bank");

  return (
    // React resets the form after each submit to the default values: empty after an add,
    // the typed values after a refusal (so nothing has to be retyped).
    <form action={formAction} className="grid gap-4">
      {recipient ? <input type="hidden" name="id" value={recipient.id} /> : null}
      <Input id="r-name" name="name" required label={t("nameLabel")} defaultValue={values?.name ?? ""} />
      <Input
        id="r-country"
        name="country"
        required
        maxLength={2}
        label={t("countryLabel")}
        hint={t("countryHint")}
        defaultValue={values?.country ?? ""}
        className="uppercase"
      />
      <Input id="r-region" name="region" label={t("regionLabel")} hint={t("regionHint")} defaultValue={values?.region ?? ""} />
      <label className="oc-choice">
        <input type="checkbox" name="sensitive" defaultChecked={Boolean(values?.sensitive)} />
        <span>
          {t("sensitiveLabel")} <span className="oc-muted block text-sm">{t("sensitiveHint")}</span>
        </span>
      </label>
      <fieldset className="m-0 grid gap-1 border-0 p-0">
        <legend className="mb-1 text-sm font-semibold">{t("methodLegend")}</legend>
        {(["bank", "wallet"] as const).map((m) => (
          <label key={m} className="oc-choice">
            <input type="radio" name="method" value={m} checked={method === m} onChange={() => setMethod(m)} />
            {t(`methods.${m}`)}
          </label>
        ))}
      </fieldset>
      {method === "bank" ? (
        <Input id="r-iban" name="iban" required label={t("ibanLabel")} hint={t("ibanHint")} defaultValue={values?.iban ?? ""} autoComplete="off" />
      ) : (
        <Input
          id="r-wallet"
          name="walletAddress"
          required
          label={t("walletLabel")}
          hint={t("walletHint")}
          defaultValue={values?.walletAddress ?? ""}
          autoComplete="off"
          spellCheck={false}
        />
      )}
      <Input
        id="r-mobile"
        name="mobileMoney"
        type="tel"
        label={t("mobileLabel")}
        hint={t("mobileHint")}
        defaultValue={values?.mobileMoney ?? ""}
        autoComplete="off"
      />
      <div>
        <Button type="submit" disabled={pending} aria-busy={pending || undefined}>
          {pending ? t("saving") : editing ? t("saveChanges") : t("add")}
        </Button>
      </div>
      {state.status === "invalid" ? (
        <div role="alert" className="oc-alert" data-testid="recipient-invalid">
          <Ban size={20} aria-hidden="true" className="oc-alert-icon" />
          <ul className="m-0 grid gap-1 pl-5">
            {state.problems.map((p) => (
              <li key={p}>{t(`problems.${p}`)}</li>
            ))}
          </ul>
        </div>
      ) : null}
      {state.status === "saved" ? (
        <div role="status" className="oc-alert" data-tone="success" data-testid="recipient-saved">
          <CircleCheck size={20} aria-hidden="true" className="oc-alert-icon" />
          <span>{editing ? t("updated", { name: state.name }) : t("added", { name: state.name })}</span>
        </div>
      ) : null}
    </form>
  );
}
