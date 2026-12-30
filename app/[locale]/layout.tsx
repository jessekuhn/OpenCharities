import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { hasLocale, NextIntlClientProvider } from "next-intl";
import { FormMessages } from "@/components/ui";
import { TestModeBanner } from "@/features/test-mode";
import { routing } from "@/i18n/routing";
import { BRAND_FONTS_URL } from "@/lib/fonts";

export const metadata: Metadata = {
  title: "OpenCharities · Aid distribution (Group 5 prototype)",
  description: "Payout planning and tracking module on top of OpenCharities. Test mode and simulated funds only.",
};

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
        <link rel="stylesheet" href={BRAND_FONTS_URL} />
      </head>
      <body>
        <NextIntlClientProvider>
          <TestModeBanner locale={locale} />
          <FormMessages />
          {children}
        </NextIntlClientProvider>
      </body>
    </html>
  );
}
