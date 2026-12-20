"use server";

import { cookies } from "next/headers";
import { getLocale } from "next-intl/server";
import { redirect } from "@/i18n/routing";
import { ensureDemoWorkspace, DEMO_FUNDRAISER_ID } from "@/features/first-run/demo-workspace";
import { isProductionBuild } from "@/lib/config";
import { getStore } from "@/lib/store";
import { getSessionRepository, getTeamRepository, SESSION_COOKIE } from "./server";
import { safeNextPath, SESSION_TTL_MS } from "./sessions";
import type { SignInState } from "./state";

function field(formData: FormData, name: string): string {
  const value = formData.get(name);
  return typeof value === "string" ? value : "";
}

/** US-01: signs a staff member in and returns them to the page they asked for. */
export async function signInAction(
  _previous: SignInState,
  formData: FormData,
): Promise<SignInState> {
  const locale = await getLocale();
  const account = await getTeamRepository().verify(
    field(formData, "email"),
    field(formData, "password"),
  );
  // One message for unknown email and wrong password, so accounts cannot be guessed.
  if (!account) return { status: "refused", email: field(formData, "email") };

  // US-06: the first-run demo workspace has its pot and recipients before any screen opens.
  if (account.fundraiserId === DEMO_FUNDRAISER_ID) await ensureDemoWorkspace(getStore(), new Date());
  const token = await getSessionRepository().create(account.id, new Date());
  (await cookies()).set(SESSION_COOKIE, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: isProductionBuild(),
    path: "/",
    maxAge: SESSION_TTL_MS / 1000,
  });
  return redirect({ href: safeNextPath(formData.get("next")), locale });
}

/** Ends the session on the server and removes the cookie. */
export async function signOutAction(): Promise<void> {
  const locale = await getLocale();
  const jar = await cookies();
  const token = jar.get(SESSION_COOKIE)?.value;
  if (token) await getSessionRepository().remove(token);
  jar.delete(SESSION_COOKIE);
  redirect({ href: "/sign-in", locale });
}
