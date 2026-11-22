"use client";

import { Bell } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { showToast } from "@/components/feedback/Toaster";
import { Link } from "@/i18n/routing";
import type { NotificationFeed } from "./load";

const POLL_MS = 10_000;

export interface NotificationBellLabels {
  open: string;
  title: string;
  empty: string;
  markRead: string;
  enableDesktop: string;
  desktopOn: string;
  desktopBlocked: string;
}

/**
 * The bell in the top bar. It asks the server every few seconds, counts what
 * is unread, and alerts on anything new: a toast while the tab is in view, and
 * a desktop notification when the tab is hidden and the user allowed them.
 */
export function NotificationBell({ locale, labels }: { locale: string; labels: NotificationBellLabels }) {
  const [feed, setFeed] = useState<NotificationFeed>({ unread: 0, items: [] });
  const [open, setOpen] = useState(false);
  const [permission, setPermission] = useState<NotificationPermission | "unsupported">("unsupported");
  const known = useRef<Set<string> | null>(null);

  const load = useCallback(async () => {
    try {
      const res = await fetch(`/api/notifications?locale=${encodeURIComponent(locale)}`, { cache: "no-store" });
      if (!res.ok) return;
      const next = (await res.json()) as NotificationFeed;
      if (known.current) {
        const fresh = next.items.filter((i) => !known.current!.has(i.id));
        for (const item of fresh.reverse()) {
          if (document.hidden && "Notification" in window && Notification.permission === "granted") {
            new Notification("OpenCharities", { body: item.text, tag: item.id });
          } else {
            showToast({ tone: "info", message: item.text });
          }
        }
      }
      known.current = new Set(next.items.map((i) => i.id));
      setFeed(next);
    } catch {
      // Offline or the server restarted: try again on the next tick.
    }
  }, [locale]);

  useEffect(() => {
    setPermission("Notification" in window ? Notification.permission : "unsupported");
    void load();
    const timer = window.setInterval(() => void load(), POLL_MS);
    return () => window.clearInterval(timer);
  }, [load]);

  const markRead = async () => {
    await fetch("/api/notifications", { method: "POST" });
    setFeed((f) => ({ unread: 0, items: f.items.map((i) => ({ ...i, unread: false })) }));
  };

  const enableDesktop = async () => {
    setPermission(await Notification.requestPermission());
  };

  const time = (iso: string) => new Intl.DateTimeFormat(locale, { dateStyle: "short", timeStyle: "short" }).format(new Date(iso));

  return (
    <div className="relative">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        aria-controls="notification-panel"
        aria-label={labels.open}
        className="relative flex h-11 w-11 items-center justify-center rounded-full border border-brand-border bg-brand-white"
      >
        <Bell size={20} aria-hidden="true" />
        {feed.unread > 0 ? (
          <span className="absolute -right-1 -top-1 flex h-5 min-w-5 items-center justify-center rounded-full bg-brand-purple px-1 text-xs font-bold text-brand-white">
            {feed.unread}
          </span>
        ) : null}
      </button>

      {open ? (
        <div
          id="notification-panel"
          className="absolute right-0 z-20 mt-2 grid w-80 max-w-[calc(100vw-2rem)] gap-3 rounded-2xl border border-brand-border bg-brand-white p-4"
        >
          <div className="flex items-center justify-between gap-3">
            <span className="font-semibold">{labels.title}</span>
            {feed.unread > 0 ? (
              <button type="button" onClick={() => void markRead()} className="text-sm underline">
                {labels.markRead}
              </button>
            ) : null}
          </div>
          {feed.items.length === 0 ? <p className="oc-muted m-0 text-sm">{labels.empty}</p> : null}
          <ul className="m-0 grid max-h-80 list-none gap-2 overflow-y-auto p-0">
            {feed.items.map((item) => (
              <li key={item.id} className={["rounded-xl p-2 text-sm", item.unread ? "bg-brand-lavender" : ""].join(" ")}>
                <Link href={item.href} onClick={() => setOpen(false)} className="no-underline">
                  <span className="block text-brand-text">{item.text}</span>
                  <span className="block text-xs text-brand-text-muted">{time(item.at)}</span>
                </Link>
              </li>
            ))}
          </ul>
          {permission === "default" ? (
            <button type="button" onClick={() => void enableDesktop()} className="oc-btn" data-variant="secondary">
              {labels.enableDesktop}
            </button>
          ) : null}
          {permission === "granted" ? <p className="oc-muted m-0 text-xs">{labels.desktopOn}</p> : null}
          {permission === "denied" ? <p className="oc-muted m-0 text-xs">{labels.desktopBlocked}</p> : null}
        </div>
      ) : null}
    </div>
  );
}
