import { PlanRunScreen } from "@/features/payout-runs";

export const dynamic = "force-dynamic";

function first(value: string | string[] | undefined): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}

export default async function PlannerPage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { locale } = await params;
  const q = await searchParams;
  return (
    <PlanRunScreen
      locale={locale}
      query={{ ngo: first(q.ngo), recipients: first(q.recipients), amount: first(q.amount), refused: first(q.refused) }}
    />
  );
}
