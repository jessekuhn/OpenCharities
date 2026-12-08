import { getCurrentStaff } from "@/features/auth";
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
  // Each page checks the session itself (requireStaff); the frame only shows who is signed in.
  const staff = await getCurrentStaff();
  return (
    <CockpitShell locale={locale} staff={staff}>
      {children}
    </CockpitShell>
  );
}
