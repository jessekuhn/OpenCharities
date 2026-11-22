"use client";

import {
  ArrowLeftRight,
  ClipboardCheck,
  Coins,
  FileText,
  HandCoins,
  LayoutDashboard,
  ListChecks,
  LogIn,
  Scale,
  Settings,
  Wallet,
  type LucideIcon,
} from "lucide-react";
import { Link, usePathname } from "@/i18n/routing";

const ICONS = {
  dashboard: LayoutDashboard,
  planner: HandCoins,
  runs: ListChecks,
  onboarding: ClipboardCheck,
  reconciliation: Scale,
  reports: FileText,
  routeCosts: Coins,
  settings: Settings,
  myPayouts: Wallet,
  transactions: ArrowLeftRight,
  signIn: LogIn,
} satisfies Record<string, LucideIcon>;

export type NavIcon = keyof typeof ICONS;

export interface NavSection {
  label: string;
  items: { href: string; label: string; icon: NavIcon }[];
}

/** Sidebar navigation; marks the current screen. Client-side only for the current path. */
export function CockpitNav({ sections, label }: { sections: NavSection[]; label: string }) {
  const pathname = usePathname();
  return (
    <nav aria-label={label} className="grid gap-6">
      {sections.map((section) => (
        <div key={section.label} className="grid gap-1">
          <p className="oc-eyebrow m-0 px-3 pb-1">{section.label}</p>
          {section.items.map((item) => {
            const Icon = ICONS[item.icon];
            const active = pathname === item.href || (item.href !== "/" && pathname.startsWith(`${item.href}/`));
            return (
              <Link
                key={item.href}
                href={item.href}
                aria-current={active ? "page" : undefined}
                className={[
                  "flex items-center gap-3 rounded-xl px-3 py-2 text-sm font-medium no-underline",
                  active ? "bg-brand-lavender text-brand-purple" : "text-brand-text hover:bg-brand-beige",
                ].join(" ")}
              >
                <Icon size={18} aria-hidden="true" />
                {item.label}
              </Link>
            );
          })}
        </div>
      ))}
    </nav>
  );
}
