import { CircleCheck, PlugZap, Unplug } from "lucide-react";
import { getFormatter, getTranslations } from "next-intl/server";
import { Button, Card } from "@/components/brand";
import { isAccountActive } from "@/features/review/get-repository";
import { Link } from "@/i18n/routing";
import { disconnectAction } from "./connect-actions";
import { getProviderConnectionRepository } from "./get-repository";
import { ENABLED_PROVIDERS, enabledProvider, isConnected } from "./providers";

const NOTICES = ["connected", "disconnected", "not_connected", "provider_not_enabled", "account_inactive"] as const;
const GOOD: readonly string[] = ["connected", "disconnected"];

/** US-22: the payment account in the fundraiser's name, connected from OC's enabled providers. */
export async function ProviderCard({ locale, fundraiserId, notice }: { locale: string; fundraiserId: string; notice?: string }) {
  const t = await getTranslations({ locale, namespace: "Providers" });
  const format = await getFormatter({ locale });
  const [connection, active] = await Promise.all([getProviderConnectionRepository(fundraiserId).get(), isAccountActive(fundraiserId)]);
  const connected = isConnected(connection);
  const shown = NOTICES.find((n) => n === notice);

  return (
    <Card accent="lavender" className="grid gap-4" data-testid="provider-card">
      <h2>{t("title")}</h2>
      <p className="m-0">{t("lead")}</p>
      {shown ? (
        <p role={GOOD.includes(shown) ? "status" : "alert"} className="oc-alert m-0" data-tone={GOOD.includes(shown) ? "success" : undefined} data-testid="provider-notice">
          {t(`notices.${shown}`)}
        </p>
      ) : null}
      {connected && connection ? (
        <div className="grid gap-3">
          <p className="m-0 flex flex-wrap items-center gap-2" data-testid="provider-status">
            <span className="oc-badge" data-tone="success">
              <CircleCheck size={16} aria-hidden="true" /> {t("connected")}
            </span>
            <strong>{enabledProvider(connection.providerId)?.name}</strong>
            <span className="oc-muted text-sm">
              {t("connectedMeta", { account: connection.accountRef, when: format.dateTime(new Date(connection.connectedAt), { dateStyle: "medium" }) })}
            </span>
          </p>
          <form action={disconnectAction} className="grid gap-2">
            <p className="oc-muted m-0 text-sm">{t("disconnectHint")}</p>
            <div>
              <Button type="submit" variant="secondary">
                <Unplug size={16} aria-hidden="true" /> {t("disconnect")}
              </Button>
            </div>
          </form>
        </div>
      ) : (
        <div className="grid gap-3">
          <p className="m-0" data-testid="provider-status">
            <span className="oc-badge">{t("notConnected")}</span> {t("notConnectedText")}
          </p>
          {active ? null : (
            <p role="alert" className="oc-alert m-0">
              {t("needsApproval")}
            </p>
          )}
          <ul className="m-0 grid list-none gap-2 p-0" aria-label={t("listLabel")}>
            {ENABLED_PROVIDERS.map((p) => (
              <li key={p.id} className="flex flex-wrap items-center justify-between gap-3 rounded border p-3" data-testid={`provider-${p.id}`}>
                <span className="font-semibold">{p.name}</span>
                {active ? (
                  <Link href={`/settings/payments/connect/${p.id}`} className="oc-btn" data-variant="primary" aria-label={t("connectNamed", { provider: p.name })}>
                    <PlugZap size={16} aria-hidden="true" /> {t("connect")}
                  </Link>
                ) : (
                  <Button type="button" disabled aria-label={t("connectNamed", { provider: p.name })}>
                    {t("connect")}
                  </Button>
                )}
              </li>
            ))}
          </ul>
          <p className="oc-muted m-0 text-sm">{t("listNote")}</p>
        </div>
      )}
    </Card>
  );
}
