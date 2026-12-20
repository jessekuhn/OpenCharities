import { requireOcAdmin } from "@/features/auth";
import { OversightRunScreen } from "@/features/oversight";

export default async function OversightRunPage({ params }: { params: Promise<{ locale: string; fundraiserId: string; runId: string }> }) {
  const { locale, fundraiserId, runId } = await params;
  await requireOcAdmin(locale, `/oversight/${fundraiserId}/${runId}`);
  return <OversightRunScreen locale={locale} fundraiserId={fundraiserId} runId={runId} />;
}
