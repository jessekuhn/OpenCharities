"use client";

import { Ban, CircleCheck } from "lucide-react";
import { useTranslations } from "next-intl";
import { useActionState, useState } from "react";
import { Button, Input } from "@/components/brand";
import { addEntryAction } from "./actions";
import { ENTRY_KINDS, REASON_CATEGORIES, type EntryKind } from "./lists";
import { INITIAL_ENTRY_FORM_STATE } from "./state";

/** US-05: adds a country, region or name to the fundraiser's own restriction list. */
export function EntryForm() {
  const t = useTranslations("Restrictions");
  const [state, formAction, pending] = useActionState(addEntryAction, INITIAL_ENTRY_FORM_STATE);
  const values = state.status === "invalid" ? state.values : undefined;
  const [kind, setKind] = useState<EntryKind>((values?.kind as EntryKind) || "country");

  return (
    <form action={formAction} className="grid gap-4">
      <fieldset className="m-0 grid gap-1 border-0 p-0">
        <legend className="mb-1 text-sm font-semibold">{t("kindLegend")}</legend>
        {ENTRY_KINDS.map((k) => (
          <label key={k} className="oc-choice">
            <input type="radio" name="kind" value={k} checked={kind === k} onChange={() => setKind(k)} />
            {t(`kinds.${k}`)}
          </label>
        ))}
      </fieldset>
      {kind === "name" ? <Input id="e-name" name="name" required label={t("nameLabel")} hint={t("nameHint")} defaultValue={values?.name ?? ""} /> : null}
      <Input
        id="e-country"
        name="country"
        required={kind !== "name"}
        maxLength={2}
        label={t("countryLabel")}
        hint={t("countryHint")}
        defaultValue={values?.country ?? ""}
        className="uppercase"
      />
      {kind === "region" ? <Input id="e-region" name="region" required label={t("regionLabel")} hint={t("regionHint")} defaultValue={values?.region ?? ""} /> : null}
      <CategorySelect id="e-category" defaultValue={values?.category} />
      <Input id="e-reason" name="reason" label={t("reasonLabel")} hint={t("reasonHint")} defaultValue={values?.reason ?? ""} />
      <div>
        <Button type="submit" disabled={pending} aria-busy={pending || undefined}>
          {pending ? t("saving") : t("add")}
        </Button>
      </div>
      {state.status === "invalid" ? (
        <div role="alert" className="oc-alert" data-testid="entry-invalid">
          <Ban size={20} aria-hidden="true" className="oc-alert-icon" />
          <ul className="m-0 grid gap-1 pl-5">
            {state.problems.map((p) => (
              <li key={p}>{t(`problems.${p}`)}</li>
            ))}
          </ul>
        </div>
      ) : null}
      {state.status === "saved" ? (
        <div role="status" className="oc-alert" data-tone="success" data-testid="entry-saved">
          <CircleCheck size={20} aria-hidden="true" className="oc-alert-icon" />
          <span>{t("saved")}</span>
        </div>
      ) : null}
    </form>
  );
}

/** US-23: the reason category, required for every own-list entry. */
export function CategorySelect({ id, defaultValue }: { id: string; defaultValue?: string }) {
  const t = useTranslations("Restrictions");
  return (
    <label className="grid gap-1 text-sm font-semibold" htmlFor={id}>
      {t("categoryLabel")}
      <select id={id} name="category" required defaultValue={defaultValue ?? ""} className="oc-input font-normal">
        <option value="" disabled>
          {t("categoryChoose")}
        </option>
        {REASON_CATEGORIES.map((c) => (
          <option key={c} value={c}>
            {t(`categories.${c}`)}
          </option>
        ))}
      </select>
    </label>
  );
}
