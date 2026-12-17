"use client";

import { Ban, CircleCheck, TriangleAlert } from "lucide-react";
import { useTranslations } from "next-intl";
import { useActionState } from "react";
import { Button } from "@/components/brand";
import { importCsvAction } from "./actions";
import type { RowError } from "./csv";
import { INITIAL_CSV_IMPORT_STATE } from "./state";

/**
 * US-03: CSV upload. Valid rows are imported; each faulty row is listed in plain language.
 * If rows look like recipients already in the list, the user confirms before anything is saved.
 */
export function CsvImportForm() {
  const t = useTranslations("Recipients");
  const [state, formAction, pending] = useActionState(importCsvAction, INITIAL_CSV_IMPORT_STATE);

  if (state.status === "confirm") {
    return (
      <form action={formAction} className="grid gap-4" data-testid="csv-confirm">
        <input type="hidden" name="csvText" value={state.csvText} />
        <div role="alert" className="oc-alert" data-tone="warning">
          <TriangleAlert size={20} aria-hidden="true" className="oc-alert-icon" />
          <div className="grid gap-2">
            <strong>{t("duplicatesTitle", { count: state.duplicates.length })}</strong>
            <ul className="m-0 grid gap-1 pl-5">
              {state.duplicates.map((d) => (
                <li key={d.row}>{t("duplicateRow", { row: d.row, name: d.name, reason: t(`duplicateReasons.${d.reason}`) })}</li>
              ))}
            </ul>
            <span>{t("duplicatesNothingSaved")}</span>
          </div>
        </div>
        <RowErrors errors={state.errors} />
        <div className="flex flex-wrap gap-3">
          <Button type="submit" name="intent" value="import_new" disabled={pending || state.newCount === 0}>
            {t("importNewOnly", { count: state.newCount })}
          </Button>
          <Button type="submit" name="intent" value="import_all" variant="secondary" disabled={pending}>
            {t("importAll", { count: state.newCount + state.duplicates.length })}
          </Button>
          <Button type="submit" name="intent" value="cancel" variant="secondary" disabled={pending}>
            {t("cancelImport")}
          </Button>
        </div>
      </form>
    );
  }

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
        <Button type="submit" name="intent" value="upload" disabled={pending} aria-busy={pending || undefined}>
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
            <span>
              {t("csvImported", { count: state.imported })}
              {state.skipped > 0 ? ` ${t("csvSkippedDuplicates", { count: state.skipped })}` : ""}
            </span>
          </div>
          <RowErrors errors={state.errors} />
        </div>
      ) : null}
    </form>
  );
}

/** Faulty rows, each with its plain-language reasons ("Row 4: country is missing"). */
function RowErrors({ errors }: { errors: RowError[] }) {
  const t = useTranslations("Recipients");
  if (errors.length === 0) return null;
  return (
    <div role="alert" className="oc-alert" data-testid="csv-row-errors">
      <TriangleAlert size={20} aria-hidden="true" className="oc-alert-icon" />
      <div className="grid gap-1">
        <strong>{t("csvRowsSkipped", { count: errors.length })}</strong>
        <ul className="m-0 grid gap-1 pl-5">
          {errors.map((e) => (
            <li key={e.row}>{t("csvRowError", { row: e.row, problems: e.problems.map((p) => t(`rowProblems.${p}`)).join("; ") })}</li>
          ))}
        </ul>
      </div>
    </div>
  );
}
