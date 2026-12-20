"use server";

import { cookies } from "next/headers";
import { getLocale } from "next-intl/server";
import { getSessionRepository, getTeamRepository, SESSION_COOKIE } from "@/features/auth/server";
import { SESSION_TTL_MS } from "@/features/auth/sessions";
import { getReviewRepository } from "@/features/review/get-repository";
import { redirect } from "@/i18n/routing";
import { getRefusedLiveKeyNames, isProductionBuild } from "@/lib/config";
import { getStore } from "@/lib/store";
import { register } from "./register";
import type { RegistrationState, RegistrationValues } from "./state";

const text = (formData: FormData, name: string) => (typeof formData.get(name) === "string" ? (formData.get(name) as string) : "");

/** US-21: public registration (no account yet); signs the new administrator in and opens the overview. */
export async function registerAction(_previous: RegistrationState, formData: FormData): Promise<RegistrationState> {
  const locale = await getLocale();
  const values: RegistrationValues = {
    kind: text(formData, "kind") === "individual" ? "individual" : "organization",
    workspace: text(formData, "workspace"),
    name: text(formData, "name"),
    email: text(formData, "email"),
  };
  if (getRefusedLiveKeyNames().length > 0) return { status: "refused", problem: "not_test_mode", values };
  const result = await register(
    { kind: text(formData, "kind"), workspace: values.workspace, name: values.name, email: values.email, password: text(formData, "password"), passwordAgain: text(formData, "passwordAgain") },
    { store: getStore(), team: getTeamRepository(), reviews: getReviewRepository() },
    new Date(),
  );
  if (!result.ok) return { status: "refused", problem: result.problem, values };

  const token = await getSessionRepository().create(result.memberId, new Date());
  (await cookies()).set(SESSION_COOKIE, token, { httpOnly: true, sameSite: "lax", secure: isProductionBuild(), path: "/", maxAge: SESSION_TTL_MS / 1000 });
  return redirect({ href: "/overview", locale });
}
