import { getTranslations } from "next-intl/server";
import type { SessionUser } from "@/features/access";
import { getRunStore, money, type StoredNotification } from "@/features/payout-runs";

export interface NotificationItem {
  id: string;
  at: string;
  text: string;
  /** Path without locale. */
  href: string;
  unread: boolean;
}

export interface NotificationFeed {
  unread: number;
  items: NotificationItem[];
}

/** Who hears what: NGO staff get run and confirmation news, a recipient gets news about their own money. */
export function audiencesFor(user: SessionUser): string[] {
  const audiences: string[] = [];
  if (user.roles.includes("planner") || user.roles.includes("reviewer")) audiences.push("planners");
  if (user.recipientId) audiences.push(`recipient:${user.recipientId}`);
  return audiences;
}

type T = Awaited<ReturnType<typeof getTranslations>>;

function render(n: StoredNotification, t: T, locale: string): string {
  const p = n.params;
  const cents = (key: string) => money(Number(p[key] ?? 0), locale);
  switch (n.kind) {
    case "run_created":
      return t("run_created", { runId: String(p.runId), count: Number(p.count), total: cents("totalCents"), ngoId: String(p.ngoId) });
    case "run_executed":
      return t("run_executed", { runId: String(p.runId), sent: Number(p.sent), failed: Number(p.failed) });
    case "payout_ready":
      return t("payout_ready", { amount: cents("amountCents"), reference: String(p.reference) });
    case "payout_confirmed":
      return t("payout_confirmed", { recipientId: String(p.recipientId), reference: String(p.reference) });
    case "payout_disputed":
      return t("payout_disputed", { recipientId: String(p.recipientId), reference: String(p.reference) });
    case "ngo_approved":
      return t("ngo_approved", { ngoId: String(p.ngoId), reviewer: String(p.reviewer) });
  }
}

/** The signed-in user's latest notifications, in their language, with the unread count. */
export async function loadNotifications(user: SessionUser, locale: string, limit = 15): Promise<NotificationFeed> {
  const store = getRunStore();
  const t = await getTranslations({ locale, namespace: "Notifications" });
  const [list, seenAt] = await Promise.all([store.listNotifications(audiencesFor(user), limit), store.notificationsSeenAt(user.email)]);
  const items = list.map((n) => ({ id: n.id, at: n.at, text: render(n, t, locale), href: n.href, unread: !seenAt || n.at > seenAt }));
  return { unread: items.filter((i) => i.unread).length, items };
}

export async function markNotificationsSeen(user: SessionUser, now = new Date()): Promise<void> {
  await getRunStore().markNotificationsSeen(user.email, now.toISOString());
}
