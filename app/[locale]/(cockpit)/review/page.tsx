import { requireOcAdmin } from "@/features/auth";
import { ReviewQueueScreen } from "@/features/review";

export default async function ReviewPage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  await requireOcAdmin(locale, "/review");
  return <ReviewQueueScreen locale={locale} />;
}
