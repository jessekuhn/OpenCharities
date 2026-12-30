import { CircleAlert } from "lucide-react";
import { getTranslations } from "next-intl/server";
import type { Connections } from "@/features/payment-settings/providers";
import { countryName, type Recipient } from "@/features/recipients/recipient";
import { Link } from "@/i18n/routing";
import { checkPlan, completePlan, missingRoutes, pathKey, possiblePlans, providersToConnect, routeRecipient } from "./route-plan";
import { getRouteText, getStepNames } from "./route-text";
import type { Payout } from "./run";

/** The route of one payout in the run's table: its steps, and for planned payouts a choice of the routes that work. */
export async function RouteCell({ locale, payout, recipient, connections, form, canPlan }: { locale: string; payout: Payout; recipient?: Recipient; connections: Connections; form: string; canPlan: boolean }) {
  const t = await getTranslations({ locale, namespace: "Runs" });
  const [names, text] = await Promise.all([getStepNames(locale), getRouteText(locale)]);
  const steps = (plan: Parameters<typeof names>[0]) => (
    <span className="oc-muted block text-sm" data-testid={`steps-line-${payout.reference}`}>
      {names(plan).join(" → ")}
    </span>
  );
  if (payout.state !== "planned" || !recipient)
    return (
      <>
        {t(`routes.${payout.route}`)}
        {payout.walletId ? steps(payout) : null}
      </>
    );

  const details = routeRecipient(recipient);
  // The money account has its own column; here it only shows in the line of steps.
  const { accountId, ...plan } = completePlan(payout, details, connections);
  const ready = checkPlan(plan, details, connections).status === "valid";
  const plans = possiblePlans(details, connections);
  const connect = providersToConnect(details, connections);
  const missing = missingRoutes(details, connections);
  const current = pathKey(plan);
  return (
    <div className="grid gap-1">
      {canPlan && (plans.length > 1 || !ready) ? (
        <select form={form} name={`route:${payout.id}`} defaultValue={ready ? current : ""} key={current} aria-label={t("routeLabel", { reference: payout.reference })} className="oc-input w-full min-w-48 max-w-72 font-normal" data-testid={`route-${payout.reference}`}>
          {ready ? null : <option value="">{t("chooseRoute")}</option>}
          {plans.map((p) => (
            <option key={pathKey(p)} value={pathKey(p)}>
              {text(p)}
            </option>
          ))}
          {connect.map((p) => (
            <option key={p.id} disabled value={`connect:${p.id}`}>
              {t("routeNeedsConnection", { provider: p.name })}
            </option>
          ))}
        </select>
      ) : (
        t(`routes.${payout.route}`)
      )}
      {ready ? (
        steps({ ...plan, accountId })
      ) : (
        <span className="flex items-start gap-1 text-sm font-semibold" data-testid={`route-not-ready-${payout.reference}`}>
          <CircleAlert size={16} aria-hidden="true" className="mt-0.5 shrink-0" />
          {t("routeNotReady")}
        </span>
      )}
      {canPlan && connect.length > 0 ? (
        <Link href="/settings/payments" className="text-sm">
          {t("connectProviders")}
        </Link>
      ) : null}
      {missing.length > 0 ? (
        <details className="text-sm">
          <summary className="oc-muted cursor-pointer">{t("routeReasonsTitle")}</summary>
          <ul className="oc-muted m-0 grid gap-1 pl-5" data-testid={`route-reasons-${payout.reference}`}>
            {missing.map((m) => (
              <li key={m.route}>
                {t(`routes.${m.route}`)}: {t(`routeReasons.${m.reason}`, { country: countryName(recipient.country), providers: m.providers.map((p) => p.name).join(", ") })}
              </li>
            ))}
          </ul>
        </details>
      ) : null}
    </div>
  );
}
