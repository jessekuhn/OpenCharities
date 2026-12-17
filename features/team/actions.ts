"use server";

import { revalidatePath } from "next/cache";
import { getLocale } from "next-intl/server";
import { getTeamRepository, isRole, requireStaff, type Role } from "@/features/auth";
import type { Member } from "@/features/auth/team";
import { redirect } from "@/i18n/routing";
import { inviteLink } from "./link";
import type { InviteState, RenewState } from "./state";

/** US-33: every team change needs the administrator role and is logged with name and time. */
async function administrator(): Promise<{ locale: string; me: Member }> {
  const locale = await getLocale();
  const staff = await requireStaff(locale, "/team", "manage_team");
  const me = await getTeamRepository().get(staff.accountId);
  if (!me) return redirect({ href: "/sign-in", locale });
  return { locale, me };
}

function text(formData: FormData, name: string): string {
  const value = formData.get(name);
  return typeof value === "string" ? value : "";
}

export async function inviteAction(_previous: InviteState, formData: FormData): Promise<InviteState> {
  const { locale, me } = await administrator();
  const name = text(formData, "name");
  const email = text(formData, "email");
  const typedRole = formData.get("role");
  const role: Role = isRole(typedRole) ? typedRole : "planner";
  const result = await getTeamRepository().invite(me, { name, email, role }, new Date());
  if (!result.ok) return { status: "refused", problem: result.refusal, name, email, role };
  revalidatePath("/[locale]/(cockpit)/team", "page");
  return { status: "invited", name: result.member.name, email: result.member.email, role, link: await inviteLink(locale, result.token) };
}

export async function renewInviteAction(memberId: string, _previous: RenewState): Promise<RenewState> {
  const { locale, me } = await administrator();
  const result = await getTeamRepository().renewInvite(me, memberId, new Date());
  if (!result.ok) return { status: "refused" };
  revalidatePath("/[locale]/(cockpit)/team", "page");
  return { status: "renewed", link: await inviteLink(locale, result.token) };
}

export async function changeRoleAction(memberId: string, formData: FormData): Promise<void> {
  const { locale, me } = await administrator();
  const role = formData.get("role");
  const result = isRole(role) ? await getTeamRepository().changeRole(me, memberId, role, new Date()) : { ok: false as const, refusal: "not_found" as const };
  revalidatePath("/[locale]/(cockpit)", "layout");
  redirect({ href: { pathname: "/team", query: { notice: result.ok ? "role_changed" : result.refusal } }, locale });
}

export async function removeMemberAction(memberId: string): Promise<void> {
  const { locale, me } = await administrator();
  const result = await getTeamRepository().remove(me, memberId, new Date());
  revalidatePath("/[locale]/(cockpit)", "layout");
  redirect({ href: { pathname: "/team", query: { notice: result.ok ? "removed" : result.refusal } }, locale });
}
