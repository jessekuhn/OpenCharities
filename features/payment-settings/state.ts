import type { PayoutNetwork, Refusal } from "./check";

/** What the save action reports back to the form. Never contains the key itself. */
export type SaveConfigState =
  | { status: "idle" }
  | { status: "refused"; refusals: Refusal[]; live: boolean }
  | { status: "saved"; network: PayoutNetwork; keyHint: string | null };

export const INITIAL_SAVE_STATE: SaveConfigState = { status: "idle" };
