import { createHash, timingSafeEqual } from "node:crypto";

/**
 * US-01: the fundraisers and staff accounts of the prototype. Test accounts only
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

export function findAccount(id: string): StaffAccount | undefined {
  return DEMO_ACCOUNTS.find((a) => a.id === id);
}

/** Display name of a staff account, for "who did this" columns. */
export function staffName(id: string): string {
  return findAccount(id)?.name ?? id;
}

function digest(value: string): Buffer {
  return createHash("sha256").update(value).digest();
}

/** The account for these credentials, or null. Compares in constant time; the email is case-insensitive. */
export function verifyCredentials(
  email: string,
  password: string,
): StaffAccount | null {
  const account = DEMO_ACCOUNTS.find(
    (a) => a.email === email.trim().toLowerCase(),
  );
  const expected = account?.demoPassword ?? "\u0000no-account";
  const matches = timingSafeEqual(digest(password), digest(expected));
  return account && matches ? account : null;
}

/** US-01: staff only ever act on their own fundraiser's data. */
export function canAccessFundraiser(
  staff: { fundraiserId: string },
  fundraiserId: string,
): boolean {
  return staff.fundraiserId === fundraiserId;
}
