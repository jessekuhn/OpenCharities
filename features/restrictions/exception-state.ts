import type { ExceptionProblem } from "./exceptions";

export type ExceptionFormState =
  | { status: "idle" }
  | { status: "invalid"; problems: ExceptionProblem[]; values: { entryId: string; fundraiserId: string; reason: string; endsOn: string } }
  | { status: "granted"; id: string };

export const INITIAL_EXCEPTION_FORM_STATE: ExceptionFormState = { status: "idle" };
