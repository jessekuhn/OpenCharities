import { accountKeys, type RecipientInput } from "./recipient";

/**
 * US-03: rows of an import that look like recipients we already have. The
 * import then waits for the user to confirm (import only new rows, or all).
 */
export type DuplicateReason = "same_name_and_account" | "same_account" | "same_name" | "repeated_in_file";

export interface DuplicateRow {
  row: number;
  name: string;
  reason: DuplicateReason;
}

function nameKey(name: string): string {
  return name.trim().toLowerCase().replace(/\s+/g, " ");
}

/** Compares each valid row with the existing recipients and with the rows above it in the same file. */
export function findDuplicates(
  rows: readonly { row: number; recipient: RecipientInput }[],
  existing: readonly RecipientInput[],
): DuplicateRow[] {
  const names = new Set(existing.map((r) => nameKey(r.name)));
  const accounts = new Set(existing.flatMap(accountKeys));
  const both = new Set(existing.flatMap((r) => accountKeys(r).map((a) => `${nameKey(r.name)}|${a}`)));
  const seenInFile = new Set<string>();
  const duplicates: DuplicateRow[] = [];

  for (const { row, recipient } of rows) {
    const name = nameKey(recipient.name);
    const own = accountKeys(recipient);
    const reason: DuplicateReason | null = own.some((a) => both.has(`${name}|${a}`))
      ? "same_name_and_account"
      : own.some((a) => accounts.has(a))
        ? "same_account"
        : names.has(name)
          ? "same_name"
          : seenInFile.has(name) || own.some((a) => seenInFile.has(a))
            ? "repeated_in_file"
            : null;
    if (reason) duplicates.push({ row, name: recipient.name, reason });
    seenInFile.add(name);
    for (const a of own) seenInFile.add(a);
  }
  return duplicates;
}
