import type { Role } from "@/features/auth/roles";
import type { TeamRefusal } from "@/features/auth/team";

export type InviteState =
  | { status: "idle" }
  | { status: "invited"; name: string; email: string; role: Role; link: string }
  | { status: "refused"; problem: TeamRefusal; name: string; email: string; role: Role };

export const INITIAL_INVITE_STATE: InviteState = { status: "idle" };

export type RenewState = { status: "idle" } | { status: "renewed"; link: string } | { status: "refused" };
export const INITIAL_RENEW_STATE: RenewState = { status: "idle" };

export type AcceptState = { status: "idle" } | { status: "refused"; problem: TeamRefusal };
export const INITIAL_ACCEPT_STATE: AcceptState = { status: "idle" };
