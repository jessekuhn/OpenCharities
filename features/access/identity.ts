import { timingSafeEqual } from "node:crypto";
import { DEMO_ACCOUNTS, type DemoAccount, type SessionUser } from "./accounts";

/**
 * The login seam. Today it checks the demo accounts; the Firebase Auth
 * emulator or OpenCharities' own login is another implementation.
 */
export interface IdentityProvider {
  readonly source: "demo-accounts" | "firebase-auth";
  verifyPassword(email: string, password: string): Promise<SessionUser | null>;
  findUser(email: string): Promise<SessionUser | null>;
}

function sameText(a: string, b: string): boolean {
  const left = Buffer.from(a);
  const right = Buffer.from(b);
  return left.length === right.length && timingSafeEqual(left, right);
}

function toUser({ email, displayName, roles, recipientId }: DemoAccount): SessionUser {
  return { email, displayName, roles: [...roles], recipientId };
}

export function createDemoIdentityProvider(accounts: readonly DemoAccount[] = DEMO_ACCOUNTS): IdentityProvider {
  const byEmail = (email: string) => accounts.find((a) => a.email === email.trim().toLowerCase());
  return {
    source: "demo-accounts",
    verifyPassword(email, password) {
      const account = byEmail(email);
      return Promise.resolve(account && sameText(account.password, password) ? toUser(account) : null);
    },
    findUser(email) {
      const account = byEmail(email);
      return Promise.resolve(account ? toUser(account) : null);
    },
  };
}
