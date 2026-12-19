import type { EntryProblem, RawEntry } from "./lists";

export type EntryFormState =
  | { status: "idle" }
  | { status: "invalid"; problems: EntryProblem[]; values: RawEntry }
  | { status: "saved" };

export const INITIAL_ENTRY_FORM_STATE: EntryFormState = { status: "idle" };
