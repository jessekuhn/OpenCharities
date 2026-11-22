import { RunScreen } from "@/features/payout-runs";

export const dynamic = "force-dynamic";

function first(value: string | string[] | undefined): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}

export default async function RunPage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string; id: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { locale, id } = await params;
  const q = await searchParams;
  return <RunScreen locale={locale} runId={id} query={{ sent: first(q.sent), failed: first(q.failed), waiting: first(q.waiting) }} />;
}
