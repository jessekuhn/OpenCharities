import { validateRecipient, type FieldProblem, type RecipientInput } from "./recipient";

/**
 * US-03: CSV import. The first line names the columns (any order, any case):
 * name, country, method, iban, wallet_address, and optionally region (US-05), sensitive (US-14, yes/no) and mobile_money (US-26). Rows are numbered as in a
 * spreadsheet, so the header is row 1 and the first recipient is row 2.
 */
export const CSV_COLUMNS = ["name", "country", "method", "iban", "wallet_address"] as const;

export interface RowError {
  row: number;
  problems: FieldProblem[];
}

export type CsvProblem = "csv_empty" | "csv_missing_columns" | "csv_unreadable";

export type CsvResult =
  | { ok: true; valid: { row: number; recipient: RecipientInput }[]; errors: RowError[] }
  | { ok: false; problem: CsvProblem; missingColumns?: string[] };

/** Splits CSV text into rows of fields; handles quoted fields with commas, quotes ("") and line breaks. */
export function parseCsv(text: string): string[][] | null {
  const rows: string[][] = [];
  let row: string[] = [];
  let field = "";
  let quoted = false;
  const BOM = String.fromCharCode(0xfeff);
  const input = text.startsWith(BOM) ? text.slice(1) : text; // byte order mark from Excel
  for (let i = 0; i < input.length; i++) {
    const c = input[i];
    if (quoted) {
      if (c === '"' && input[i + 1] === '"') {
        field += '"';
        i++;
      } else if (c === '"') quoted = false;
      else field += c;
    } else if (c === '"' && field === "") quoted = true;
    else if (c === ",") {
      row.push(field);
      field = "";
    } else if (c === "\n" || c === "\r") {
      if (c === "\r" && input[i + 1] === "\n") i++;
      row.push(field);
      rows.push(row);
      row = [];
      field = "";
    } else field += c;
  }
  if (quoted) return null;
  if (field !== "" || row.length > 0) {
    row.push(field);
    rows.push(row);
  }
  return rows;
}

export function importRecipientsCsv(text: string): CsvResult {
  const rows = parseCsv(text);
  if (rows === null) return { ok: false, problem: "csv_unreadable" };
  const [header, ...data] = rows;
  if (!header || header.every((h) => h.trim() === "")) return { ok: false, problem: "csv_empty" };

  const columns = header.map((h) => h.trim().toLowerCase().replace(/\s+/g, "_"));
  const missing = ["name", "country", "method"].filter((c) => !columns.includes(c));
  if (missing.length > 0) return { ok: false, problem: "csv_missing_columns", missingColumns: missing };
  const at = (fields: string[], column: string) => {
    const index = columns.indexOf(column);
    return index === -1 ? "" : (fields[index] ?? "");
  };

  const valid: { row: number; recipient: RecipientInput }[] = [];
  const errors: RowError[] = [];
  data.forEach((fields, i) => {
    const row = i + 2;
    if (fields.every((f) => f.trim() === "")) return; // blank lines are skipped, not errors
    const result = validateRecipient({
      name: at(fields, "name"),
      country: at(fields, "country"),
      region: at(fields, "region"),
      sensitive: at(fields, "sensitive"),
      method: at(fields, "method"),
      iban: at(fields, "iban"),
      walletAddress: at(fields, "wallet_address"),
      mobileMoney: at(fields, "mobile_money"),
    });
    if (result.ok) valid.push({ row, recipient: result.recipient });
    else errors.push({ row, problems: result.problems });
  });
  if (valid.length === 0 && errors.length === 0) return { ok: false, problem: "csv_empty" };
  return { ok: true, valid, errors };
}
