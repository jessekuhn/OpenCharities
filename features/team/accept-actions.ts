"use server";

import { cookies } from "next/headers";
import { getLocale } from "next-intl/server";
import { getTeamRepository } from "@/features/auth";
import { getSessionRepository, SESSION_COOKIE } from "@/features/auth/server";
import { SESSION_TTL_MS } from "@/features/auth/sessions";
import { redirect } from "@/i18n/routing";
import { isProductionBuild } from "@/lib/config";
import type { AcceptState } from "./state";

/*
 * US-33: public on purpose. The invited person has no account yet; the secret
 * invitation link is their proof. They choose a password and get exactly the
 * role the administrator assigned. Listed in PUBLIC_ACTION_FILES (features/auth/guard.ts).
 */
export async function acceptInviteAction(_previous: AcceptState, formData: FormData): Promise<AcceptState> {
  const locale = await getLocale();
  const field = (name: string) => {
    const value = formData.get(name);
    return typeof value === "string" ? value : "";
  };
  const now = new Date();
  const result = await getTeamRepository().accept(field("token"), field("password"), field("passwordAgain"), now);
  if (!result.ok) return { status: "refused", problem: result.refusal };

  // Signed in straight away, so the one step ends inside the workspace.
  const token = await getSessionRepository().create(result.member.id, now);
  (await cookies()).set(SESSION_COOKIE, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: isProductionBuild(),
    path: "/",
    maxAge: SESSION_TTL_MS / 1000,
  });
  return redirect({ href: "/overview", locale });
}
