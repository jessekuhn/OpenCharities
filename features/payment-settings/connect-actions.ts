"use server";

import { revalidatePath } from "next/cache";
import { getLocale } from "next-intl/server";
import { requireStaff } from "@/features/auth";
import { isAccountActive } from "@/features/review/get-repository";
import { redirect } from "@/i18n/routing";
import { getProviderConnectionRepository } from "./get-repository";
import { enabledProvider } from "./providers";

const PATH = "/settings/payments";

/** US-22: finishes the (simulated) provider onboarding; only enabled providers, only approved accounts. */
export async function finishConnectAction(providerId: string): Promise<void> {
  const locale = await getLocale();
  const staff = await requireStaff(locale, PATH, "manage_payment_settings");
  const back = (notice: string) => redirect({ href: { pathname: PATH, query: { notice } }, locale });
  if (!enabledProvider(providerId)) return back("provider_not_enabled");
  if (!(await isAccountActive(staff.fundraiserId))) return back("account_inactive");
  await getProviderConnectionRepository(staff.fundraiserId).connect(providerId, staff.name, new Date());
  revalidatePath("/[locale]/(cockpit)", "layout");
  return back("connected");
}

/** US-22: disconnects the payment account; new runs and pay-outs are refused until one is connected again. */
export async function disconnectAction(): Promise<void> {
  const locale = await getLocale();
  const staff = await requireStaff(locale, PATH, "manage_payment_settings");
  const done = await getProviderConnectionRepository(staff.fundraiserId).disconnect(staff.name, new Date());
  revalidatePath("/[locale]/(cockpit)", "layout");
  return redirect({ href: { pathname: PATH, query: { notice: done ? "disconnected" : "not_connected" } }, locale });
}
