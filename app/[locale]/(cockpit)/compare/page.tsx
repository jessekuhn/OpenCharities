import { requireStaff } from "@/features/auth";
import { ComparisonScreen } from "@/features/route-comparison";

export default async function ComparePage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string }>;
  searchParams: Promise<{ country?: string | string[]; amount?: string | string[] }>;
}) {
  const { locale } = await params;
  await requireStaff(locale, "/compare");
  const { country, amount } = await searchParams;
  return <ComparisonScreen locale={locale} country={typeof country === "string" ? country : undefined} amount={typeof amount === "string" ? amount : undefined} />;
}
