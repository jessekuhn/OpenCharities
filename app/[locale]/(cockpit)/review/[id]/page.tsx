import { requireOcAdmin } from "@/features/auth";
import { ReviewCaseScreen } from "@/features/review";

export default async function ReviewCasePage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string; id: string }>;
  searchParams: Promise<{ notice?: string | string[] }>;
}) {
  const { locale, id } = await params;
  await requireOcAdmin(locale, `/review/${id}`);
  const { notice } = await searchParams;
  return <ReviewCaseScreen locale={locale} fundraiserId={id} notice={typeof notice === "string" ? notice : undefined} />;
}
