"use client";

import { Ban, CircleCheck, TriangleAlert } from "lucide-react";
import { useTranslations } from "next-intl";
import { useActionState } from "react";
import { Button } from "@/components/brand";
import { importCsvAction } from "./actions";
import { INITIAL_CSV_IMPORT_STATE } from "./state";

/** US-03: CSV upload. Valid rows are imported; each faulty row is listed in plain language. */
export function CsvImportForm() {
  const t = useTranslations("Recipients");
  const [state, formAction, pending] = useActionState(importCsvAction, INITIAL_CSV_IMPORT_STATE);

  return (
    <form action={formAction} className="grid gap-4">
      <div className="oc-field">
        <label htmlFor="r-csv">{t("csvLabel")}</label>
        <input id="r-csv" name="file" type="file" accept=".csv,text/csv" required className="oc-input" aria-describedby="r-csv-hint" />
        <span id="r-csv-hint" className="oc-hint">
          {t("csvHint")}
        </span>
      </div>
      <div>
        <Button type="submit" disabled={pending} aria-busy={pending || undefined}>
          {pending ? t("importing") : t("import")}
        </Button>
      </div>
      {state.status === "failed" ? (
        <div role="alert" className="oc-alert" data-testid="csv-failed">
          <Ban size={20} aria-hidden="true" className="oc-alert-icon" />
          <span>{t(`csvProblems.${state.problem}`, { columns: state.missingColumns?.join(", ") ?? "" })}</span>
        </div>
      ) : null}
      {state.status === "imported" ? (
        <div className="grid gap-3">
          <div role="status" className="oc-alert" data-tone="success" data-testid="csv-imported">
            <CircleCheck size={20} aria-hidden="true" className="oc-alert-icon" />
            <span>{t("csvImported", { count: state.imported })}</span>
          </div>
          {state.errors.length > 0 ? (
            <div role="alert" className="oc-alert" data-testid="csv-row-errors">
              <TriangleAlert size={20} aria-hidden="true" className="oc-alert-icon" />
              <div className="grid gap-1">
                <strong>{t("csvRowsSkipped", { count: state.errors.length })}</strong>
                <ul className="m-0 grid gap-1 pl-5">
                  {state.errors.map((e) => (
                    <li key={e.row}>
                      {t("csvRowError", { row: e.row, problems: e.problems.map((p) => t(`rowProblems.${p}`)).join("; ") })}
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          ) : null}
        </div>
      ) : null}
    </form>
  );
}
