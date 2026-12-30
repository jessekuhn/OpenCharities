import { getTranslations } from "next-intl/server";
import { enabledProvider } from "@/features/payment-settings/providers";
import { pathOf, type RoutePlan, type StepId } from "./route-plan";

/** The steps of a route in words, e.g. ["Your account", "Bridge", "Yellow Card", "Mobile money"]. */
export async function getStepNames(locale: string): Promise<(plan: RoutePlan) => string[]> {
  const t = await getTranslations({ locale, namespace: "RouteBuilder" });
  const name = (step: StepId) => {
    const [kind, id] = step.split(":");
    return kind === "account" ? (id ? (enabledProvider(id)?.name ?? id) : t("account")) : kind === "to" ? t(`ends.${id as "bank" | "mobile" | "cash" | "wallet"}`) : (enabledProvider(id)?.name ?? id);
  };
  return (plan) => pathOf(plan).map(name);
}

/** One line for selects: the direct ways by name, the stablecoin ways by their steps. */
export async function getRouteText(locale: string): Promise<(plan: RoutePlan) => string> {
  const t = await getTranslations({ locale, namespace: "Runs" });
  const tb = await getTranslations({ locale, namespace: "RouteBuilder" });
  const names = await getStepNames(locale);
  return (plan) => (plan.walletId ? tb("stablecoinVia", { steps: names(plan).slice(1).join(" → ") }) : t(`routes.${plan.route}`));
}
