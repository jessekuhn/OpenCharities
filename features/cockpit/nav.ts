/**
 * The module's navigation as data. Each user story that adds a screen adds one
 * item here; labels are message keys in the "Cockpit" namespace.
 */
export type NavIcon = "overview" | "pot" | "recipients" | "runs" | "settings";

export interface NavItem {
  href: string;
  labelKey: string;
  icon: NavIcon;
}

export interface NavSection {
  labelKey: string;
  items: NavItem[];
}

export const NAV_SECTIONS: NavSection[] = [
  {
    labelKey: "sectionWorkspace",
    items: [
      { href: "/overview", labelKey: "navOverview", icon: "overview" },
      { href: "/pot", labelKey: "navPot", icon: "pot" },
      { href: "/recipients", labelKey: "navRecipients", icon: "recipients" },
      { href: "/runs", labelKey: "navRuns", icon: "runs" },
    ],
  },
  {
    labelKey: "sectionSettings",
    items: [{ href: "/settings/payments", labelKey: "navPaymentSettings", icon: "settings" }],
  },
];

/** True when `pathname` is the item's screen or one of its sub-screens. */
export function isActive(pathname: string, href: string): boolean {
  return pathname === href || pathname.startsWith(`${href}/`);
}
