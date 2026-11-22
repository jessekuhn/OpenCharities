import type { Recipient } from "@/lib/oc-api";

/**
 * The provider seam of the payout planner. UI and planning logic only see this
 * interface; fixture, API and (later) real implementations return the same
 * camelCase shapes.
 */
export interface RecipientProvider {
  readonly source: "fixture" | "api";
  /** Every registered recipient. The course data holds 50; the API pages through them. */
  listAll(): Promise<Recipient[]>;
}
