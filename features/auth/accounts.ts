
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
];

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
];

export function fundraiserName(id: string): string {
  return FUNDRAISERS.find((f) => f.id === id)?.name ?? id;
}

/** US-01: staff only ever act on their own fundraiser's data. */
export function canAccessFundraiser(
  staff: { fundraiserId: string },
  fundraiserId: string,
): boolean {
  return staff.fundraiserId === fundraiserId;
}
