/**
 * Demo accounts for the cold demo. These are published TEST credentials for
 * fictional users (see docs/preconditions.md); they open nothing outside this
 * prototype. A real deployment replaces this list with the platform's own login.
 */
export type Role = "planner" | "reviewer" | "recipient";

export interface SessionUser {
  email: string;
  displayName: string;
  roles: Role[];
  /** Set for recipient accounts: the recipient this login speaks for. */
  recipientId: string | null;
}

export interface DemoAccount extends SessionUser {
  password: string;
}

const TEST_PASSWORD = "group05-test-2026";

const recipientAccounts: DemoAccount[] = Array.from({ length: 10 }, (_, i) => {
  const id = `REC-${String(i + 1).padStart(3, "0")}`;
  return {
    email: `${id.toLowerCase()}@group05.example.org`,
    password: TEST_PASSWORD,
    displayName: `Recipient ${id}`,
    roles: ["recipient"],
    recipientId: id,
  };
});

export const DEMO_ACCOUNTS: readonly DemoAccount[] = [
  {
    email: "finance@group05.example.org",
    password: TEST_PASSWORD,
    displayName: "Test Finance Officer",
    roles: ["planner", "reviewer"],
    recipientId: null,
  },
  ...recipientAccounts,
];

export function hasRole(user: SessionUser | null, role: Role): user is SessionUser {
  return Boolean(user?.roles.includes(role));
}
