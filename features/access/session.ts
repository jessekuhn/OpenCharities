import { createHmac, timingSafeEqual } from "node:crypto";

export const SESSION_COOKIE = "group05_session";
export const SESSION_TTL_SECONDS = 8 * 60 * 60;

function sign(payload: string, secret: string): string {
  return createHmac("sha256", secret).update(payload).digest("base64url");
}

/** A signed token naming the account and its expiry. It holds no password and no personal data beyond the test email. */
export function createSessionToken(email: string, secret: string, now: Date, ttlSeconds = SESSION_TTL_SECONDS): string {
  const payload = Buffer.from(JSON.stringify({ e: email, x: Math.floor(now.getTime() / 1000) + ttlSeconds })).toString("base64url");
  return `${payload}.${sign(payload, secret)}`;
}

/** Returns the email in a valid, unexpired token, or null. */
export function readSessionToken(token: string | undefined, secret: string, now: Date): string | null {
  if (!token) return null;
  const [payload, signature] = token.split(".");
  if (!payload || !signature) return null;
  const expected = Buffer.from(sign(payload, secret));
  const given = Buffer.from(signature);
  if (expected.length !== given.length || !timingSafeEqual(expected, given)) return null;
  try {
    const data = JSON.parse(Buffer.from(payload, "base64url").toString("utf8")) as { e?: unknown; x?: unknown };
    if (typeof data.e !== "string" || typeof data.x !== "number") return null;
    return data.x * 1000 > now.getTime() ? data.e : null;
  } catch {
    return null;
  }
}

/** Only same-site paths may be used as a post-login target, never another host. */
export function safeNextPath(next: string | null | undefined, fallback: string): string {
  if (!next || !next.startsWith("/") || next.startsWith("//") || next.includes("\\")) return fallback;
  return next;
}
