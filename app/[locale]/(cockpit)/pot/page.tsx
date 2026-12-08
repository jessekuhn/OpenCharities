import { requireStaff } from "@/features/auth";
import { PotScreen } from "@/features/pot";

export default async function PotPage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  const staff = await requireStaff(locale, "/pot");
  return <PotScreen locale={locale} fundraiserId={staff.fundraiserId} />;
}
