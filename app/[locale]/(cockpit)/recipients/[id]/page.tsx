import { requireStaff } from "@/features/auth";
import { RecipientEditScreen } from "@/features/recipients";

export default async function RecipientEditPage({ params }: { params: Promise<{ locale: string; id: string }> }) {
  const { locale, id } = await params;
  const staff = await requireStaff(locale, `/recipients/${id}`);
  return <RecipientEditScreen locale={locale} fundraiserId={staff.fundraiserId} id={id} />;
}
