import { RouteCostScreen } from "@/features/route-costs";

export const dynamic = "force-dynamic";

export default async function RouteCostsPage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { locale } = await params;
  const q = await searchParams;
  const query = Object.fromEntries(Object.entries(q).map(([k, v]) => [k, Array.isArray(v) ? v[0] : v]));
  return <RouteCostScreen locale={locale} query={query} />;
}
