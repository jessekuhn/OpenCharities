import { createHash, randomBytes } from "node:crypto";
import type { DocumentStore } from "@/lib/store";
import type { Role } from "./roles";
import { createStoreTeamRepository, type TeamRepository } from "./team";

/** How long a sign-in lasts. */
export const SESSION_TTL_MS = 8 * 60 * 60 * 1000;

/** Who is signed in, as screens and actions see it. */
export interface StaffSession {
  accountId: string;
  email: string;
  name: string;
  fundraiserId: string;
  /** US-33: read from the account store on every request, so changes apply at once. */
  role: Role;
}

interface StoredSession {
  accountId: string;
  expiresAt: string;
}

type SessionDocument = Record<string, StoredSession>;

const DOCUMENT = "sessions";

/** Only a hash of the token is stored, so the session file alone cannot be used to sign in. */
function hashToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

export interface SessionRepository {
  /** Starts a session and returns the token for the cookie. */
  create(accountId: string, now: Date): Promise<string>;
  /**
   * The signed-in staff member, or null for an unknown or expired token, or a
   * member who was removed (US-33: they lose access at their next request).
   */
  find(token: string, now: Date): Promise<StaffSession | null>;
  remove(token: string): Promise<void>;
}

export function createStoreSessionRepository(
  store: DocumentStore,
  team: TeamRepository = createStoreTeamRepository(store),
): SessionRepository {
  return {
    async create(accountId, now) {
      const token = randomBytes(32).toString("base64url");
      const expiresAt = new Date(now.getTime() + SESSION_TTL_MS).toISOString();
      await store.update<SessionDocument>(DOCUMENT, (current) => {
        // Drop expired sessions while we are here.
        const kept = Object.entries(current ?? {}).filter(
          ([, s]) => new Date(s.expiresAt) > now,
        );
        return {
          ...Object.fromEntries(kept),
          [hashToken(token)]: { accountId, expiresAt },
        };
      });
      return token;
    },
    async find(token, now) {
      const stored = (await store.get<SessionDocument>(DOCUMENT))?.[
        hashToken(token)
      ];
      if (!stored || new Date(stored.expiresAt) <= now) return null;
      const member = await team.get(stored.accountId);
      if (!member || member.status !== "active") return null;
      return {
        accountId: member.id,
        email: member.email,
        name: member.name,
        fundraiserId: member.fundraiserId,
        role: member.role,
      };
    },
    async remove(token) {
      await store.update<SessionDocument>(DOCUMENT, (current) => {
        const next = { ...(current ?? {}) };
        delete next[hashToken(token)];
        return next;
      });
    },
  };
}

/** Where to go after signing in: only a path inside the module, never another site. */
export function safeNextPath(next: unknown): string {
  if (
    typeof next !== "string" ||
    !/^\/(?!\/)[a-z0-9/-]*$/.test(next) ||
    next.startsWith("/sign-in")
  )
    return "/overview";
  return next;
}
