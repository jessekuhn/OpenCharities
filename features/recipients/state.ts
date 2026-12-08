import type { CsvProblem, RowError } from "./csv";
import type { FieldProblem, RawRecipient } from "./recipient";

export type RecipientFormState =
  | { status: "idle" }
  | { status: "invalid"; problems: FieldProblem[]; values: RawRecipient }
  | { status: "saved"; name: string };

export const INITIAL_RECIPIENT_FORM_STATE: RecipientFormState = { status: "idle" };

export type CsvImportState =
  | { status: "idle" }
  | { status: "failed"; problem: CsvProblem | "file_missing" | "file_too_large"; missingColumns?: string[] }
  | { status: "imported"; imported: number; errors: RowError[] };

export const INITIAL_CSV_IMPORT_STATE: CsvImportState = { status: "idle" };
