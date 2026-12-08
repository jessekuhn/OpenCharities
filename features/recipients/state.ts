import type { CsvProblem, RowError } from "./csv";
import type { DuplicateRow } from "./duplicates";
import type { FieldProblem, RawRecipient } from "./recipient";

export type RecipientFormState =
  | { status: "idle" }
  | { status: "invalid"; problems: FieldProblem[]; values: RawRecipient }
  | { status: "saved"; name: string };

export const INITIAL_RECIPIENT_FORM_STATE: RecipientFormState = { status: "idle" };

export type CsvImportState =
  | { status: "idle" }
  | { status: "failed"; problem: CsvProblem | "file_missing" | "file_too_large"; missingColumns?: string[] }
  // The file has rows that look like existing recipients: nothing is saved until the user decides.
  | { status: "confirm"; csvText: string; newCount: number; duplicates: DuplicateRow[]; errors: RowError[] }
  | { status: "imported"; imported: number; skipped: number; errors: RowError[] };

export const INITIAL_CSV_IMPORT_STATE: CsvImportState = { status: "idle" };
