/**
 * US-33: roles inside one fundraiser. Decided with the team (Dec 2026):
 * administrators do everything; approvers plan and pay out; planners plan.
 * In a one-person NGO the administrator holds every role.
 */
export const ROLES = ["administrator", "approver", "planner"] as const;
export type Role = (typeof ROLES)[number];

export type Permission =
  /** Pot top-ups, recipients, creating payout runs. */
  | "plan"
  /** Paying a run out (simulated): the approval step. */
  | "pay_out"
  /** Payment settings (US-18 surface). */
  | "manage_payment_settings"
  /** US-05: marking recipients as verified (a check before money moves). */
  | "verify_recipients"
  /** US-05: editing the fundraiser's own restriction list. */
  | "manage_restrictions"
  /** Inviting staff, changing roles, removing access. */
  | "manage_team";

const ROLE_PERMISSIONS: Record<Role, readonly Permission[]> = {
  administrator: ["plan", "pay_out", "verify_recipients", "manage_restrictions", "manage_payment_settings", "manage_team"],
  approver: ["plan", "pay_out", "verify_recipients"],
  planner: ["plan"],
};

export function can(role: Role, permission: Permission): boolean {
  return ROLE_PERMISSIONS[role].includes(permission);
}

export function isRole(value: unknown): value is Role {
  return typeof value === "string" && (ROLES as readonly string[]).includes(value);
}
