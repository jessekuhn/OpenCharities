import { CockpitShell } from "@/features/cockpit";

/** Every screen of the aid distribution module sits in the cockpit frame: sidebar, top bar, content. */
export default async function CockpitLayout({
  children,
  params,
}: {
  children: React.ReactNode;
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  return <CockpitShell locale={locale}>{children}</CockpitShell>;
}
