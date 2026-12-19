"use client";

import { Ban, CircleCheck } from "lucide-react";
import { useTranslations } from "next-intl";
import { useActionState } from "react";
import { Button, Input } from "@/components/brand";
import { grantExceptionAction } from "./exception-actions";
import { INITIAL_EXCEPTION_FORM_STATE } from "./exception-state";

/** US-30: open one OC policy entry for one named fundraiser, with a reason and an end date. */
export function ExceptionForm({ entries, fundraisers }: { entries: { id: string; label: string }[]; fundraisers: { id: string; name: string }[] }) {
  const t = useTranslations("Policy");
  const [state, formAction, pending] = useActionState(grantExceptionAction, INITIAL_EXCEPTION_FORM_STATE);
  const values = state.status === "invalid" ? state.values : undefined;
  const select = (id: string, name: string, label: string, options: { value: string; label: string }[], value?: string) => (
    <label className="grid gap-1 text-sm font-semibold" htmlFor={id}>
      {label}
      <select id={id} name={name} required defaultValue={value ?? ""} className="oc-input font-normal">
        <option value="" disabled>
          {t("choose")}
        </option>
        {options.map((o) => (
          <option key={o.value} value={o.value}>
            {o.label}
          </option>
        ))}
      </select>
    </label>
  );
  return (
    <form action={formAction} className="grid gap-4">
      {select("x-entry", "entryId", t("entryLabel"), entries.map((e) => ({ value: e.id, label: e.label })), values?.entryId)}
      {select("x-fundraiser", "fundraiserId", t("fundraiserLabel"), fundraisers.map((f) => ({ value: f.id, label: f.name })), values?.fundraiserId)}
      <Input id="x-reason" name="reason" required label={t("reasonLabel")} hint={t("reasonHint")} defaultValue={values?.reason ?? ""} />
      <Input id="x-ends" name="endsOn" type="date" required label={t("endsLabel")} hint={t("endsHint")} defaultValue={values?.endsOn ?? ""} />
      <div>
        <Button type="submit" disabled={pending} aria-busy={pending || undefined}>
          {t("grant")}
        </Button>
      </div>
      {state.status === "invalid" ? (
        <div role="alert" className="oc-alert" data-testid="exception-invalid">
          <Ban size={20} aria-hidden="true" className="oc-alert-icon" />
          <ul className="m-0 grid gap-1 pl-5">
            {state.problems.map((p) => (
              <li key={p}>{t(`problems.${p}`)}</li>
            ))}
          </ul>
        </div>
      ) : null}
      {state.status === "granted" ? (
        <div role="status" className="oc-alert" data-tone="success" data-testid="exception-granted">
          <CircleCheck size={20} aria-hidden="true" className="oc-alert-icon" />
          <span>{t("granted", { id: state.id })}</span>
        </div>
      ) : null}
    </form>
  );
}
