import { accountKey, type RecipientInput } from "./recipient";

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
  const accounts = new Set(existing.map(accountKey));
  const both = new Set(existing.map((r) => `${nameKey(r.name)}|${accountKey(r)}`));
  const seenInFile = new Set<string>();
  const duplicates: DuplicateRow[] = [];

  for (const { row, recipient } of rows) {
    const name = nameKey(recipient.name);
    const account = accountKey(recipient);
    const reason: DuplicateReason | null = both.has(`${name}|${account}`)
      ? "same_name_and_account"
      : accounts.has(account)
        ? "same_account"
        : names.has(name)
          ? "same_name"
          : seenInFile.has(name) || seenInFile.has(account)
            ? "repeated_in_file"
            : null;
    if (reason) duplicates.push({ row, name: recipient.name, reason });
    seenInFile.add(name);
    seenInFile.add(account);
  }
  return duplicates;
}
