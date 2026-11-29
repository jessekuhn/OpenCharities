import { getLocale } from "next-intl/server";
import { NotFoundContent } from "@/components/feedback/NotFoundContent";

/** 404 inside a locale: renders in app/[locale]/layout.tsx, so the document and test-mode bar are already there. */
export default async function LocaleNotFound() {
  const locale = await getLocale();
  return <NotFoundContent locale={locale} />;
}
