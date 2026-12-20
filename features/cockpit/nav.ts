/**
 * The module's navigation as data. Each user story that adds a screen adds one
 * item here; labels are message keys in the "Cockpit" namespace.
 */
import type { Permission } from "@/features/auth/roles";

export type NavIcon = "overview" | "pot" | "recipients" | "runs" | "team" | "restrictions" | "settings" | "review";

export interface NavItem {
  href: string;
  labelKey: string;
  icon: NavIcon;
  /** US-33: shown only to roles with this permission. */
  permission?: Permission;
  /** US-19: "oc" items are for OC admins only; every other item is for fundraiser staff only. */
  audience?: "oc";
}

export interface NavSection {
  labelKey: string;
  items: NavItem[];
}

export const NAV_SECTIONS: NavSection[] = [
  {
    labelKey: "sectionOc",
    items: [
      { href: "/review", labelKey: "navReview", icon: "review", audience: "oc" },
      { href: "/policy", labelKey: "navPolicy", icon: "restrictions", audience: "oc" },
      { href: "/oversight", labelKey: "navOversight", icon: "runs", audience: "oc" },
    ],
  },
  {
    labelKey: "sectionWorkspace",
    items: [
      { href: "/overview", labelKey: "navOverview", icon: "overview" },
      { href: "/pot", labelKey: "navPot", icon: "pot" },
      { href: "/recipients", labelKey: "navRecipients", icon: "recipients" },
      { href: "/runs", labelKey: "navRuns", icon: "runs" },
      // US-12
      { href: "/compare", labelKey: "navCompare", icon: "runs" },
      { href: "/restrictions", labelKey: "navRestrictions", icon: "restrictions" },
    ],
  },
  {
    labelKey: "sectionSettings",
    items: [
      { href: "/team", labelKey: "navTeam", icon: "team", permission: "manage_team" },
      { href: "/settings/payments", labelKey: "navPaymentSettings", icon: "settings", permission: "manage_payment_settings" },
    ],
  },
];

/** True when `pathname` is the item's screen or one of its sub-screens. */
export function isActive(pathname: string, href: string): boolean {
  return pathname === href || pathname.startsWith(`${href}/`);
}
