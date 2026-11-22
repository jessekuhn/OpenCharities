"use server";

import { redirect } from "@/i18n/routing";
import { checkPaymentConfig } from "./check";

/** Checks and forgets: the key is never stored, logged or put in a URL. */
export async function checkPaymentConfigAction(formData: FormData): Promise<void> {
  const key = formData.get("key");
  const locale = formData.get("locale");
  const result = checkPaymentConfig(typeof key === "string" ? key : "", formData.get("liveMode") === "on");
  // Server actions must be async; nothing here needs awaiting.
  await Promise.resolve();
  redirect({ href: { pathname: "/settings/payments", query: { result } }, locale: typeof locale === "string" ? locale : "en" });
}
