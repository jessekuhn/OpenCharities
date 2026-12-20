import { requireOcAdmin } from "@/features/auth";
import { OversightScreen } from "@/features/oversight";

export default async function OversightPage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  await requireOcAdmin(locale, "/oversight");
  return <OversightScreen locale={locale} />;
}
