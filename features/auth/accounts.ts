
import { registeredFundraisers } from "./registered";

/**
 * US-01: the fundraisers of the prototype and the two demo administrators the
 * account store starts with (US-33, `team.ts`). Test accounts only
 * (fictional, test mode); a real identity provider replaces this file behind the
 * same functions.
 */
export interface Fundraiser {
  id: string;
  name: string;
}

export interface StaffAccount {
  id: string;
  email: string;
  name: string;
  fundraiserId: string;
  /** Test password, shown on the sign-in screen. Never a real password. */
  demoPassword: string;
}

export const FUNDRAISERS: readonly Fundraiser[] = [
  { id: "fundraiser-a", name: "Fundraiser A (demo)" },
  { id: "fundraiser-b", name: "Fundraiser B (demo)" },
  // US-19: the provider rejected C and holds D for review (simulated), so both start inactive.
  { id: "fundraiser-c", name: "Fundraiser C (demo)" },
  { id: "fundraiser-d", name: "Fundraiser D (demo)" },
  // US-06: a fresh workspace for the timed first run (pot and three verified recipients, no runs).
  { id: "fundraiser-e", name: "Fundraiser E (demo, first run)" },
  { id: "opencharities", name: "OpenCharities (OC admin)" },
];

/** US-19: accounts of this organization are OC admins: they work the review queue, not a fundraiser's funds. */
export const OC_FUNDRAISER_ID = "opencharities";

export function isOcAdmin(staff: { fundraiserId: string }): boolean {
  return staff.fundraiserId === OC_FUNDRAISER_ID;
}

export const DEMO_ACCOUNTS: readonly StaffAccount[] = [
  {
    id: "staff-a",
    email: "staff-a@example.org",
    name: "Alex (staff, A)",
    fundraiserId: "fundraiser-a",
    demoPassword: "test-pass-a",
  },
  {
    id: "staff-b",
    email: "staff-b@example.org",
    name: "Bo (staff, B)",
    fundraiserId: "fundraiser-b",
    demoPassword: "test-pass-b",
  },
  {
    id: "staff-c",
    email: "staff-c@example.org",
    name: "Cam (staff, C)",
    fundraiserId: "fundraiser-c",
    demoPassword: "test-pass-c",
  },
  {
    id: "staff-d",
    email: "staff-d@example.org",
    name: "Dee (staff, D)",
    fundraiserId: "fundraiser-d",
    demoPassword: "test-pass-d",
  },
  {
    id: "staff-e",
    email: "staff-e@example.org",
    name: "Eli (staff, E)",
    fundraiserId: "fundraiser-e",
    demoPassword: "test-pass-e",
  },
  {
    id: "oc-admin",
    email: "oc-admin@example.org",
    name: "Ola (OC admin)",
    fundraiserId: "opencharities",
    demoPassword: "test-pass-oc",
  },
];

/** The demo fundraisers plus those that registered themselves (US-21). */
export function allFundraisers(): Fundraiser[] {
  return [...FUNDRAISERS, ...registeredFundraisers().map(({ id, name }) => ({ id, name }))];
}

/** Fundraisers (not OC) that exist: donors, oversight and exceptions use this. */
export function isFundraiser(id: string): boolean {
  return id !== OC_FUNDRAISER_ID && allFundraisers().some((f) => f.id === id);
}

export function fundraiserName(id: string): string {
  return allFundraisers().find((f) => f.id === id)?.name ?? id;
}

/** US-01: staff only ever act on their own fundraiser's data. */
export function canAccessFundraiser(
  staff: { fundraiserId: string },
  fundraiserId: string,
): boolean {
  return staff.fundraiserId === fundraiserId;
}
