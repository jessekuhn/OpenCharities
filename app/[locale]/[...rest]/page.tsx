import { notFound } from "next/navigation";

/**
 * Catches every unknown path under a locale (/en/whatever) so it renders the
 * localized not-found page inside app/[locale]/layout.tsx. Without it, Next.js
 * falls back to the root layout, which has no <html> (see app/not-found.tsx).
 */
export default function UnknownPage() {
  notFound();
}
