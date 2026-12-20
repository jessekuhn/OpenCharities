import { createHash, randomBytes, randomUUID, scryptSync, timingSafeEqual } from "node:crypto";
import type { DocumentStore } from "@/lib/store";
import { DEMO_ACCOUNTS } from "./accounts";
import type { Role } from "./roles";

/**
 * US-33: staff accounts per fundraiser, with roles, invitations and a change log.
 * One document for all fundraisers, because an email signs in to exactly one
 * workspace. Passwords and invitation tokens are stored only as hashes.
 */
export type MemberStatus = "invited" | "active" | "removed";

export interface Member {
  id: string;
  email: string;
  name: string;
  fundraiserId: string;
  role: Role;
  status: MemberStatus;
  /** scrypt, "salt:hash" in hex; set when the invitation is accepted. */
  passwordHash?: string;
  inviteTokenHash?: string;
  inviteExpiresAt?: string;
  createdAt: string;
  acceptedAt?: string;
  removedAt?: string;
}

export type TeamAction = "registered" | "invited" | "invite_renewed" | "invite_withdrawn" | "accepted" | "role_changed" | "removed";

export interface TeamChange {
  id: string;
  fundraiserId: string;
  at: string;
  /** Member id of who made the change (the invitee themself for "accepted"). */
  by: string;
  byName: string;
  memberId: string;
  memberName: string;
  action: TeamAction;
  from?: Role;
  to?: Role;
}

interface TeamDocument {
  members: Member[];
  log: TeamChange[];
}

export const INVITE_TTL_MS = 7 * 24 * 60 * 60 * 1000;
export const MIN_PASSWORD_LENGTH = 10;

export type TeamRefusal =
  | "not_found"
  | "email_invalid"
  | "name_missing"
  | "email_taken"
  | "last_administrator"
  | "invite_invalid"
  | "password_too_short"
  | "passwords_differ";

const DOCUMENT = "team";

export function hashPassword(password: string, salt = randomBytes(16)): string {
  return `${salt.toString("hex")}:${scryptSync(password, salt, 32).toString("hex")}`;
}

export function passwordMatches(password: string, stored: string | undefined): boolean {
  const [saltHex, hashHex] = (stored ?? "").split(":");
  // Same work for unknown accounts, so timing does not tell which emails exist.
  const salt = saltHex ? Buffer.from(saltHex, "hex") : Buffer.alloc(16);
  const actual = scryptSync(password, salt, 32);
  const expected = hashHex ? Buffer.from(hashHex, "hex") : Buffer.alloc(32, 1);
  return expected.length === 32 && timingSafeEqual(actual, expected) && Boolean(hashHex);
}

function hashToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

/**
 * The demo administrators the prototype starts with (US-01 test accounts). Demo
 * accounts added in later versions (US-19) join an existing store on first read.
 */
function seed(current: TeamDocument | null, now: Date): TeamDocument {
  const doc = current ?? { members: [], log: [] };
  const known = new Set(doc.members.map((m) => m.id));
  const missing = DEMO_ACCOUNTS.filter((a) => !known.has(a.id));
  if (missing.length === 0) return doc;
  return {
    ...doc,
    members: [
      ...doc.members,
      ...missing.map((a): Member => ({
      id: a.id,
      email: a.email,
      name: a.name,
      fundraiserId: a.fundraiserId,
      role: "administrator",
      status: "active",
      passwordHash: hashPassword(a.demoPassword),
      createdAt: now.toISOString(),
      acceptedAt: now.toISOString(),
    })),
    ],
  };
}

const hasAllDemoAccounts = (doc: TeamDocument) => DEMO_ACCOUNTS.every((a) => doc.members.some((m) => m.id === a.id));

function activeAdmins(members: readonly Member[], fundraiserId: string): Member[] {
  return members.filter((m) => m.fundraiserId === fundraiserId && m.status === "active" && m.role === "administrator");
}

type Refused = { ok: false; refusal: TeamRefusal };
type InviteResult = { ok: true; member: Member; token: string } | Refused;
type TokenResult = { ok: true; token: string } | Refused;
type AcceptResult = { ok: true; member: Member } | Refused;
type RegisterResult = { ok: true; member: Member } | Refused;
type DoneResult = { ok: true } | Refused;

export interface TeamRepository {
  /** Members of one fundraiser (removed ones only when asked), oldest first. */
  members(fundraiserId: string, options?: { includeRemoved?: boolean }): Promise<Member[]>;
  get(memberId: string): Promise<Member | null>;
  /** The active member for these credentials, or null. Email is case-insensitive. */
  verify(email: string, password: string): Promise<Member | null>;
  /** Newest first. */
  log(fundraiserId: string): Promise<TeamChange[]>;
  invite(
    by: Member,
    input: { name: string; email: string; role: Role },
    now: Date,
  ): Promise<InviteResult>;
  /** New invitation link for a pending invitation (the old link stops working). */
  renewInvite(by: Member, memberId: string, now: Date): Promise<TokenResult>;
  /** The pending invitation behind a link, or null when unknown, used or expired. */
  findInvite(token: string, now: Date): Promise<Member | null>;
  /** US-21: the first administrator of a workspace that registered itself (active at once, with a password). */
  register(input: { fundraiserId: string; name: string; email: string; password: string; passwordAgain: string }, now: Date): Promise<RegisterResult>;
  accept(token: string, password: string, passwordAgain: string, now: Date): Promise<AcceptResult>;
  changeRole(by: Member, memberId: string, role: Role, now: Date): Promise<DoneResult>;
  /** Removes access (or withdraws a pending invitation). The last administrator stays. */
  remove(by: Member, memberId: string, now: Date): Promise<DoneResult>;
}

export function createStoreTeamRepository(store: DocumentStore, clock: () => Date = () => new Date()): TeamRepository {
  /** The document; on first use the demo administrators are saved once (hashing is slow on purpose). */
  const read = async (): Promise<TeamDocument> => {
    const doc = await store.get<TeamDocument>(DOCUMENT);
    if (doc && hasAllDemoAccounts(doc)) return doc;
    let seeded!: TeamDocument;
    await store.update<TeamDocument>(DOCUMENT, (current) => (seeded = seed(current ?? null, clock())));
    return seeded;
  };
  /** Runs `change` on the document under the store's lock; `change` returns the result or a refusal. */
  async function write<T>(change: (doc: TeamDocument) => { doc: TeamDocument; result: T }): Promise<T> {
    let result!: T;
    await store.update<TeamDocument>(DOCUMENT, (current) => {
      const out = change(seed(current ?? null, clock()));
      result = out.result;
      return out.doc;
    });
    return result;
  }
  const entry = (by: { id: string; name: string }, member: Member, action: TeamAction, at: Date, extra: Partial<TeamChange> = {}): TeamChange => ({
    id: randomUUID(),
    fundraiserId: member.fundraiserId,
    at: at.toISOString(),
    by: by.id,
    byName: by.name,
    memberId: member.id,
    memberName: member.name,
    action,
    ...extra,
  });
  /** The member `by` may manage: same fundraiser, not removed. */
  const target = (doc: TeamDocument, by: Member, memberId: string) =>
    doc.members.find((m) => m.id === memberId && m.fundraiserId === by.fundraiserId && m.status !== "removed");

  return {
    async members(fundraiserId, options) {
      return (await read()).members.filter((m) => m.fundraiserId === fundraiserId && (options?.includeRemoved || m.status !== "removed"));
    },
    async get(memberId) {
      return (await read()).members.find((m) => m.id === memberId) ?? null;
    },
    async verify(email, password) {
      const member = (await read()).members.find((m) => m.email === normalizeEmail(email) && m.status === "active");
      return passwordMatches(password, member?.passwordHash) && member ? member : null;
    },
    async log(fundraiserId) {
      return (await read()).log.filter((c) => c.fundraiserId === fundraiserId).reverse();
    },
    async invite(by, input, now) {
      const name = input.name.trim().replace(/\s+/g, " ");
      const email = normalizeEmail(input.email);
      if (name === "") return { ok: false, refusal: "name_missing" };
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return { ok: false, refusal: "email_invalid" };
      const token = randomBytes(24).toString("base64url");
      return write<InviteResult>((doc) => {
        if (doc.members.some((m) => m.email === email && m.status !== "removed")) return { doc, result: { ok: false as const, refusal: "email_taken" as const } };
        const member: Member = {
          id: randomUUID(),
          email,
          name,
          fundraiserId: by.fundraiserId,
          role: input.role,
          status: "invited",
          inviteTokenHash: hashToken(token),
          inviteExpiresAt: new Date(now.getTime() + INVITE_TTL_MS).toISOString(),
          createdAt: now.toISOString(),
        };
        return {
          doc: { members: [...doc.members, member], log: [...doc.log, entry(by, member, "invited", now, { to: member.role })] },
          result: { ok: true as const, member, token },
        };
      });
    },
    async renewInvite(by, memberId, now) {
      const token = randomBytes(24).toString("base64url");
      return write<TokenResult>((doc) => {
        const member = target(doc, by, memberId);
        if (!member || member.status !== "invited") return { doc, result: { ok: false as const, refusal: "not_found" as const } };
        const renewed: Member = { ...member, inviteTokenHash: hashToken(token), inviteExpiresAt: new Date(now.getTime() + INVITE_TTL_MS).toISOString() };
        return {
          doc: { members: doc.members.map((m) => (m.id === memberId ? renewed : m)), log: [...doc.log, entry(by, renewed, "invite_renewed", now)] },
          result: { ok: true as const, token },
        };
      });
    },
    async findInvite(token, now) {
      const hash = hashToken(token);
      const member = (await read()).members.find((m) => m.status === "invited" && m.inviteTokenHash === hash);
      return member && new Date(member.inviteExpiresAt ?? 0) > now ? member : null;
    },
    async register(input, now) {
      const name = input.name.trim().replace(/\s+/g, " ");
      const email = normalizeEmail(input.email);
      if (name === "") return { ok: false, refusal: "name_missing" };
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return { ok: false, refusal: "email_invalid" };
      if (input.password.length < MIN_PASSWORD_LENGTH) return { ok: false, refusal: "password_too_short" };
      if (input.password !== input.passwordAgain) return { ok: false, refusal: "passwords_differ" };
      const passwordHash = hashPassword(input.password);
      return write<RegisterResult>((doc) => {
        if (doc.members.some((m) => m.email === email && m.status !== "removed")) return { doc, result: { ok: false as const, refusal: "email_taken" as const } };
        const member: Member = { id: randomUUID(), email, name, fundraiserId: input.fundraiserId, role: "administrator", status: "active", passwordHash, createdAt: now.toISOString(), acceptedAt: now.toISOString() };
        return { doc: { members: [...doc.members, member], log: [...doc.log, entry(member, member, "registered", now, { to: "administrator" })] }, result: { ok: true as const, member } };
      });
    },
    async accept(token, password, passwordAgain, now) {
      if (password.length < MIN_PASSWORD_LENGTH) return { ok: false, refusal: "password_too_short" };
      if (password !== passwordAgain) return { ok: false, refusal: "passwords_differ" };
      const hash = hashToken(token);
      const passwordHash = hashPassword(password);
      return write<AcceptResult>((doc) => {
        const member = doc.members.find((m) => m.status === "invited" && m.inviteTokenHash === hash);
        if (!member || new Date(member.inviteExpiresAt ?? 0) <= now) return { doc, result: { ok: false as const, refusal: "invite_invalid" as const } };
        // The role is the one the administrator assigned; nothing in the link or form can change it.
        const active: Member = { ...member, status: "active", passwordHash, acceptedAt: now.toISOString(), inviteTokenHash: undefined, inviteExpiresAt: undefined };
        return {
          doc: { members: doc.members.map((m) => (m.id === member.id ? active : m)), log: [...doc.log, entry(active, active, "accepted", now, { to: active.role })] },
          result: { ok: true as const, member: active },
        };
      });
    },
    async changeRole(by, memberId, role, now) {
      return write<DoneResult>((doc) => {
        const member = target(doc, by, memberId);
        if (!member) return { doc, result: { ok: false as const, refusal: "not_found" as const } };
        if (member.role === role) return { doc, result: { ok: true as const } };
        const admins = activeAdmins(doc.members, by.fundraiserId);
        if (member.role === "administrator" && member.status === "active" && admins.length <= 1)
          return { doc, result: { ok: false as const, refusal: "last_administrator" as const } };
        const changed: Member = { ...member, role };
        return {
          doc: { members: doc.members.map((m) => (m.id === memberId ? changed : m)), log: [...doc.log, entry(by, changed, "role_changed", now, { from: member.role, to: role })] },
          result: { ok: true as const },
        };
      });
    },
    async remove(by, memberId, now) {
      return write<DoneResult>((doc) => {
        const member = target(doc, by, memberId);
        if (!member) return { doc, result: { ok: false as const, refusal: "not_found" as const } };
        const admins = activeAdmins(doc.members, by.fundraiserId);
        if (member.role === "administrator" && member.status === "active" && admins.length <= 1)
          return { doc, result: { ok: false as const, refusal: "last_administrator" as const } };
        const removed: Member = { ...member, status: "removed", removedAt: now.toISOString(), passwordHash: undefined, inviteTokenHash: undefined, inviteExpiresAt: undefined };
        const action: TeamAction = member.status === "invited" ? "invite_withdrawn" : "removed";
        return {
          doc: { members: doc.members.map((m) => (m.id === memberId ? removed : m)), log: [...doc.log, entry(by, removed, action, now)] },
          result: { ok: true as const },
        };
      });
    },
  };
}
