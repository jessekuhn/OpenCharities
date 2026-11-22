"use server";

import { getTranslations } from "next-intl/server";
import { redirect } from "@/i18n/routing";
import { setFlash } from "@/lib/flash";
import { checkPaymentConfig } from "./check";

/** Checks and forgets: the key is never stored, logged or put in a URL. */
export async function checkPaymentConfigAction(formData: FormData): Promise<void> {
  const key = formData.get("key");
  const locale = formData.get("locale");
  const result = checkPaymentConfig(typeof key === "string" ? key : "", formData.get("liveMode") === "on");
  const lang = typeof locale === "string" ? locale : "en";
  const t = await getTranslations({ locale: lang, namespace: "Toasts" });
  const refused = result === "refused_live_key" || result === "refused_live_mode";
  await setFlash(refused ? { tone: "error", message: t("liveRefused") } : { tone: "info", message: t("configChecked") });
  redirect({ href: { pathname: "/settings/payments", query: { result } }, locale: lang });
}
