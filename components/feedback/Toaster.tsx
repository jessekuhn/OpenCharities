"use client";

import { CircleCheck, Info, TriangleAlert, X } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { usePathname } from "@/i18n/routing";

export type ToastTone = "success" | "error" | "info";

export interface ToastInput {
  tone: ToastTone;
  message: string;
}

interface Toast extends ToastInput {
  id: number;
}

/** Event other client components dispatch to show a toast without sharing state. */
export const TOAST_EVENT = "group05:toast";

const FLASH_COOKIE = "group05_flash";
const AUTO_HIDE_MS = 6000;
const FLASH_CHECK_MS = 500;
const ICON = { success: CircleCheck, error: TriangleAlert, info: Info } as const;

export function showToast(toast: ToastInput): void {
  window.dispatchEvent(new CustomEvent<ToastInput>(TOAST_EVENT, { detail: toast }));
}

function takeFlash(): ToastInput | null {
  const match = document.cookie.split("; ").find((c) => c.startsWith(`${FLASH_COOKIE}=`));
  if (!match) return null;
  document.cookie = `${FLASH_COOKIE}=; Max-Age=0; path=/; SameSite=Lax`;
  try {
    const parsed = JSON.parse(decodeURIComponent(match.slice(FLASH_COOKIE.length + 1))) as Partial<ToastInput>;
    if (typeof parsed.message !== "string") return null;
    const tone: ToastTone = parsed.tone === "error" || parsed.tone === "info" ? parsed.tone : "success";
    return { tone, message: parsed.message };
  } catch {
    return null;
  }
}

/**
 * Toasts in the corner: the result of the last action (carried across the
 * redirect in a short-lived cookie) and live alerts from other components.
 * Errors are announced assertively, everything else politely.
 */
export function Toaster({ closeLabel }: { closeLabel: string }) {
  const [toasts, setToasts] = useState<Toast[]>([]);
  const nextId = useRef(1);
  const pathname = usePathname();

  const push = useCallback((input: ToastInput) => {
    const id = nextId.current++;
    setToasts((list) => [...list.slice(-3), { ...input, id }]);
    window.setTimeout(() => setToasts((list) => list.filter((t) => t.id !== id)), AUTO_HIDE_MS);
  }, []);

  // An action can redirect back to the same path (only the query changes), so
  // besides every navigation, look for a waiting message a few times a second.
  useEffect(() => {
    const check = () => {
      const flash = takeFlash();
      if (flash) push(flash);
    };
    check();
    const timer = window.setInterval(check, FLASH_CHECK_MS);
    return () => window.clearInterval(timer);
  }, [pathname, push]);

  useEffect(() => {
    const onToast = (event: Event) => push((event as CustomEvent<ToastInput>).detail);
    window.addEventListener(TOAST_EVENT, onToast);
    return () => window.removeEventListener(TOAST_EVENT, onToast);
  }, [push]);

  return (
    <div className="oc-toaster">
      <div role="status" aria-live="polite" className="grid gap-3">
        {toasts.filter((t) => t.tone !== "error").map((t) => (
          <ToastCard key={t.id} toast={t} closeLabel={closeLabel} onClose={() => setToasts((l) => l.filter((x) => x.id !== t.id))} />
        ))}
      </div>
      <div role="alert" aria-live="assertive" className="grid gap-3">
        {toasts.filter((t) => t.tone === "error").map((t) => (
          <ToastCard key={t.id} toast={t} closeLabel={closeLabel} onClose={() => setToasts((l) => l.filter((x) => x.id !== t.id))} />
        ))}
      </div>
    </div>
  );
}

function ToastCard({ toast, closeLabel, onClose }: { toast: Toast; closeLabel: string; onClose: () => void }) {
  const Icon = ICON[toast.tone];
  return (
    <div className="oc-toast" data-tone={toast.tone}>
      <Icon size={20} aria-hidden="true" className="shrink-0" />
      <p className="m-0 flex-1">{toast.message}</p>
      <button type="button" onClick={onClose} aria-label={closeLabel} className="oc-toast-close">
        <X size={16} aria-hidden="true" />
      </button>
    </div>
  );
}
