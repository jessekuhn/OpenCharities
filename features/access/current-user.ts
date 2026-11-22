import { cookies } from "next/headers";
import { getSessionSecret } from "@/lib/config";
import type { SessionUser } from "./accounts";
import { createDemoIdentityProvider, type IdentityProvider } from "./identity";
import { readSessionToken, SESSION_COOKIE } from "./session";

export function getIdentityProvider(): IdentityProvider {
  return createDemoIdentityProvider();
}

/** The signed-in user for this request, or null. Server-side only. */
export async function getCurrentUser(): Promise<SessionUser | null> {
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  const email = readSessionToken(token, getSessionSecret(), new Date());
  return email ? getIdentityProvider().findUser(email) : null;
}
