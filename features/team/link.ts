import { headers } from "next/headers";

/** Full invitation link for the simulated email (US-33). */
export async function inviteLink(locale: string, token: string): Promise<string> {
  const h = await headers();
  return `${h.get("x-forwarded-proto") ?? "http"}://${h.get("host") ?? "localhost:3001"}/${locale}/invite/${token}`;
}
