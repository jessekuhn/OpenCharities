/**
 * The planning rules a payout run must respect. These are the values we publish
 * on the preconditions sheet for the demo; they are placeholders until NGO
 * interviews give realistic caps and cut-off times.
 */
export interface PlannerRules {
  /** IANA time zone the cut-off and the calendar are evaluated in. */
  timeZone: string;
  /** Maximum total paid out per NGO per calendar day, in cents. */
  dailyCapCents: number;
  /** Local time after which nothing goes out today, "HH:MM". */
  cutOffTime: string;
  /** How many days ahead the planner may schedule before it gives up. */
  horizonDays: number;
  /** Most recipients one run may contain (the sandbox API accepts 500 per batch). */
  maxRecipients: number;
}

export const PUBLISHED_RULES: PlannerRules = {
  timeZone: "Africa/Windhoek",
  dailyCapCents: 200_00,
  cutOffTime: "15:00",
  horizonDays: 60,
  maxRecipients: 500,
};
