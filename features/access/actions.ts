"use server";

import { cookies } from "next/headers";
import { redirect } from "@/i18n/routing";
import { getSessionSecret } from "@/lib/config";
import { getIdentityProvider } from "./current-user";
import { createSessionToken, safeNextPath, SESSION_COOKIE, SESSION_TTL_SECONDS } from "./session";

function text(formData: FormData, name: string): string {
  const value = formData.get(name);
  return typeof value === "string" ? value : "";
}

export async function signInAction(formData: FormData): Promise<void> {
  const locale = text(formData, "locale") || "en";
  const requested = safeNextPath(text(formData, "next"), "");
  const user = await getIdentityProvider().verifyPassword(text(formData, "email"), text(formData, "password"));
  if (!user) {
    redirect({ href: { pathname: "/login", query: requested ? { error: "invalid", next: requested } : { error: "invalid" } }, locale });
    return;
  }
  // Without an explicit target, each role lands on its own home screen.
  const next = requested || (user.roles.includes("planner") ? "/dashboard" : user.roles.includes("recipient") ? "/my-payouts" : "/");
  (await cookies()).set(SESSION_COOKIE, createSessionToken(user.email, getSessionSecret(), new Date()), {
    httpOnly: true,
    sameSite: "lax",
    path: "/",
    maxAge: SESSION_TTL_SECONDS,
  });
  redirect({ href: next, locale });
}

export async function signOutAction(formData: FormData): Promise<void> {
  const locale = text(formData, "locale") || "en";
  (await cookies()).delete(SESSION_COOKIE);
  redirect({ href: "/login", locale });
}
