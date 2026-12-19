import { requireOcAdmin } from "@/features/auth";
import { PolicyScreen } from "@/features/restrictions/PolicyScreen";

export default async function PolicyPage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string }>;
  searchParams: Promise<{ notice?: string | string[] }>;
}) {
  const { locale } = await params;
  await requireOcAdmin(locale, "/policy");
  const { notice } = await searchParams;
  return <PolicyScreen locale={locale} notice={typeof notice === "string" ? notice : undefined} />;
}
