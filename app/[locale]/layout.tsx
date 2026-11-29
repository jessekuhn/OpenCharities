import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { hasLocale, NextIntlClientProvider } from "next-intl";
import { TestModeBanner } from "@/features/test-mode";
import { routing } from "@/i18n/routing";

export const metadata: Metadata = {
  title: "OpenCharities · Aid distribution (Group 5 prototype)",
  description: "Payout planning and tracking module on top of OpenCharities. Test mode and simulated funds only.",
};

// DM Sans for everything, Playwrite IS for the accent (the "Open" of the wordmark). Loaded from Google Fonts as oc-brand specifies.
const FONTS_URL =
  "https://fonts.googleapis.com/css2?family=DM+Sans:ital,opsz,wght@0,9..40,300..700;1,9..40,300..700&family=Playwrite+IS:wght@100..400&display=swap";

/**
 * Document shell only. The route groups bring their own frame:
 * (site) the starter's landing and examples, (cockpit) the aid distribution module.
 */
export default async function LocaleLayout({
  children,
  params,
}: {
  children: React.ReactNode;
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  if (!hasLocale(routing.locales, locale)) notFound();

  return (
    <html lang={locale}>
      <head>
        <link rel="stylesheet" href={FONTS_URL} />
      </head>
      <body>
        <NextIntlClientProvider>
          <TestModeBanner locale={locale} />
          {children}
        </NextIntlClientProvider>
      </body>
    </html>
  );
}
