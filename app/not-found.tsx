import { NotFoundContent } from "@/components/feedback/NotFoundContent";
import { TestModeBanner } from "@/features/test-mode";
import { routing } from "@/i18n/routing";
import { BRAND_FONTS_URL } from "@/lib/fonts";

/**
 * 404 for URLs outside any locale (for example /favicon.ico or /de/...).
 * The root layout (app/layout.tsx) passes children through without <html>,
 * because app/[locale]/layout.tsx owns the document. Requests that never reach
 * that layout land here, so this page must bring its own <html> and <body>.
 */
export default function GlobalNotFound() {
  const locale = routing.defaultLocale;
  return (
    <html lang={locale}>
      <head>
        <link rel="stylesheet" href={BRAND_FONTS_URL} />
      </head>
      <body>
        <TestModeBanner locale={locale} />
        <NotFoundContent locale={locale} />
      </body>
    </html>
  );
}
