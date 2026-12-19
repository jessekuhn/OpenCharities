import { cookies } from "next/headers";
import { redirect } from "@/i18n/routing";
import { getStore } from "@/lib/store";
import { isOcAdmin } from "./accounts";
import { can, type Permission } from "./roles";
import { createStoreTeamRepository, type TeamRepository } from "./team";
import {
  createStoreSessionRepository,
  type SessionRepository,
  type StaffSession,
} from "./sessions";

/** Name of the HttpOnly cookie that carries the session token. */
export const SESSION_COOKIE = "oc_session";

/** The session repository the app uses (server-side only). Swap the store here, nowhere else. */
export function getSessionRepository(): SessionRepository {
  return createStoreSessionRepository(getStore(), getTeamRepository());
}

/** US-33: staff accounts, roles and invitations (server-side only). */
export function getTeamRepository(): TeamRepository {
  return createStoreTeamRepository(getStore());
}

/** Display names of a fundraiser's staff, removed ones included, for "who did this" columns. */
export async function getStaffNames(fundraiserId: string): Promise<(id: string) => string> {
  const members = await getTeamRepository().members(fundraiserId, { includeRemoved: true });
  const names = new Map(members.map((m) => [m.id, m.name]));
  return (id) => names.get(id) ?? id;
}

/** The signed-in staff member, or null. */
export async function getCurrentStaff(): Promise<StaffSession | null> {
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  return token ? getSessionRepository().find(token, new Date()) : null;
}

/**
 * US-01: every planning page and every action that changes data calls this first.
 * Without a valid session it sends the user to sign-in (and back to `path` afterwards).
 * The guard test (`guard.test.ts`) fails if a cockpit page or a server action skips it.
 */
export async function requireStaff(
  locale: string,
  path: string,
  permission?: Permission,
): Promise<StaffSession> {
  const staff = await getCurrentStaff();
  if (!staff)
    return redirect({
      href: { pathname: "/sign-in", query: { next: path } },
      locale,
    });
  // US-19: OC admins do not work on a fundraiser's funds; their place is the review queue.
  if (isOcAdmin(staff)) return redirect({ href: "/review", locale });
  // US-33: a role without the permission is sent to the overview with a plain explanation.
  if (permission && !can(staff.role, permission))
    return redirect({
      href: { pathname: "/overview", query: { denied: permission } },
      locale,
    });
  return staff;
}

/**
 * US-19: the review queue and its decisions are for OC admins only. Staff of a
 * fundraiser are sent to their overview with a plain explanation.
 */
export async function requireOcAdmin(locale: string, path: string): Promise<StaffSession> {
  const staff = await getCurrentStaff();
  if (!staff)
    return redirect({
      href: { pathname: "/sign-in", query: { next: path } },
      locale,
    });
  if (!isOcAdmin(staff))
    return redirect({
      href: { pathname: "/overview", query: { denied: "oc_admin" } },
      locale,
    });
  return staff;
}
