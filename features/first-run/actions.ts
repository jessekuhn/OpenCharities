"use server";

import { revalidatePath } from "next/cache";
import { getLocale } from "next-intl/server";
import { requireStaff } from "@/features/auth";
import { redirect } from "@/i18n/routing";
import { getRefusedLiveKeyNames } from "@/lib/config";
import { getStore } from "@/lib/store";
import { DEMO_FUNDRAISER_ID, resetDemoWorkspace } from "./demo-workspace";

/** US-06: restores the first-run demo workspace (Fundraiser E only, test mode only) to repeat the timed test. */
export async function resetDemoWorkspaceAction(): Promise<void> {
  const locale = await getLocale();
  const staff = await requireStaff(locale, "/overview", "plan");
  const back = (notice: string) => redirect({ href: { pathname: "/overview", query: { notice } }, locale });
  if (staff.fundraiserId !== DEMO_FUNDRAISER_ID || getRefusedLiveKeyNames().length > 0) return back("reset_refused");
  await resetDemoWorkspace(getStore(), new Date());
  revalidatePath("/[locale]/(cockpit)", "layout");
  return back("reset_done");
}
