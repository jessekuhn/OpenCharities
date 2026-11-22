"use server";

import { cookies } from "next/headers";
import { getTranslations } from "next-intl/server";
import { redirect } from "@/i18n/routing";
import { getSessionSecret } from "@/lib/config";
import { setFlash } from "@/lib/flash";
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
  const t = await getTranslations({ locale, namespace: "Toasts" });
  await setFlash({ tone: "success", message: t("signedIn", { name: user.displayName }) });
  redirect({ href: next, locale });
}

export async function signOutAction(formData: FormData): Promise<void> {
  const locale = text(formData, "locale") || "en";
  (await cookies()).delete(SESSION_COOKIE);
  const t = await getTranslations({ locale, namespace: "Toasts" });
  await setFlash({ tone: "info", message: t("signedOut") });
  redirect({ href: "/login", locale });
}
