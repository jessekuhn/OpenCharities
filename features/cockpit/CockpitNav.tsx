"use client";

import { ClipboardCheck, HandCoins, LayoutDashboard, Settings, ShieldAlert, UserCog, Users, Wallet, type LucideIcon } from "lucide-react";
import { Link, usePathname } from "@/i18n/routing";
import { isActive, type NavIcon } from "./nav";

const ICONS: Record<NavIcon, LucideIcon> = {
  overview: LayoutDashboard,
  pot: Wallet,
  recipients: Users,
  runs: HandCoins,
  team: UserCog,
  restrictions: ShieldAlert,
  review: ClipboardCheck,
  settings: Settings,
};

export interface NavSectionView {
  label: string;
  items: { href: string; label: string; icon: NavIcon }[];
}

/** Grouped sidebar navigation; marks the current screen (client-side only for the current path). */
export function CockpitNav({ sections, label }: { sections: NavSectionView[]; label: string }) {
  const pathname = usePathname();
  return (
    <nav aria-label={label} className="grid gap-6">
      {sections.map((section) => (
        <div key={section.label} className="grid gap-1">
          <p className="oc-eyebrow m-0 px-3 pb-1">{section.label}</p>
          {section.items.map((item) => {
            const Icon = ICONS[item.icon];
            const active = isActive(pathname, item.href);
            return (
              <Link
                key={item.href}
                href={item.href}
                aria-current={active ? "page" : undefined}
                className="oc-nav-link"
                data-active={active}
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
