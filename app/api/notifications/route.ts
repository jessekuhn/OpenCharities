import { NextResponse, type NextRequest } from "next/server";
import { getCurrentUser } from "@/features/access";
import { loadNotifications, markNotificationsSeen } from "@/features/notifications";
import { routing } from "@/i18n/routing";

export const dynamic = "force-dynamic";

/** The signed-in user's notifications. Polled by the bell in the cockpit top bar. */
export async function GET(request: NextRequest) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "not_signed_in" }, { status: 401 });
  const requested = request.nextUrl.searchParams.get("locale");
  const locale = routing.locales.find((l) => l === requested) ?? routing.defaultLocale;
  return NextResponse.json(await loadNotifications(user, locale));
}

/** Marks everything up to now as read for the signed-in user. */
export async function POST() {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "not_signed_in" }, { status: 401 });
  await markNotificationsSeen(user);
  return NextResponse.json({ ok: true });
}
