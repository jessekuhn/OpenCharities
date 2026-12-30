import { ArrowRightLeft, CircleCheck, PlugZap, Star, Unplug } from "lucide-react";
import { getFormatter, getTranslations } from "next-intl/server";
import { Button, Card, Input } from "@/components/brand";
import { countryName } from "@/features/recipients/recipient";
import { isAccountActive } from "@/features/review/get-repository";
import { Link } from "@/i18n/routing";
import { loadAccounts } from "./accounts";
import { disconnectAction, setMainAccountAction, transferAction } from "./connect-actions";
import { ENABLED_PROVIDERS, enabledProvider, type PaymentProvider } from "./providers";

const GOOD: readonly string[] = ["connected", "disconnected", "main_changed", "transferred"];
const NOTICES = [
  ...GOOD, "not_connected", "provider_not_enabled", "account_inactive", "still_holds_money", "not_test_mode",
  "same_account", "account_not_connected", "above_balance", "amount_missing", "amount_invalid", "amount_not_positive", "amount_too_large",
];

/** The groups on the screen; a provider with several roles has its own group. */
const GROUPS = ["account", "wallet", "offramp", "combined"] as const;
const groupOf = (p: PaymentProvider) => (p.roles.length > 1 ? "combined" : p.roles[0]);

/**
 * US-22: everything the organization connects from OpenCharities' list: money accounts (one is the
 * main account, where donations land), stablecoin wallets and off-ramp providers. Simulated.
 */
export async function ProviderCard({ locale, fundraiserId, notice, noticeProvider }: { locale: string; fundraiserId: string; notice?: string; noticeProvider?: string }) {
  const t = await getTranslations({ locale, namespace: "Providers" });
  const format = await getFormatter({ locale });
  const [{ connections, accounts }, active] = await Promise.all([loadAccounts(fundraiserId), isAccountActive(fundraiserId)]);
  const euros = (cents: number) => format.number(cents / 100, { style: "currency", currency: "EUR" });
  const shown = NOTICES.find((n) => n === notice);
  const open = accounts.filter((a) => a.connected);

  return (
    <>
      {shown ? (
        <p role={GOOD.includes(shown) ? "status" : "alert"} className="oc-alert m-0" data-tone={GOOD.includes(shown) ? "success" : undefined} data-testid="provider-notice">
          {t(`notices.${shown}`, { provider: enabledProvider(noticeProvider ?? "")?.name ?? t("aProvider") })}
        </p>
      ) : null}
      {active ? null : (
        <p role="alert" className="oc-alert m-0">
          {t("needsApproval")}
        </p>
      )}
      {GROUPS.map((group) => (
        <Card key={group} accent={group === "account" ? "lavender" : "blue"} className="grid gap-4" data-testid={`providers-${group}`}>
          <h2>{t(`groups.${group}.title`)}</h2>
          <p className="m-0">{t(`groups.${group}.lead`)}</p>
          {group === "account" && open.length === 0 ? (
            <p role="status" className="oc-alert m-0" data-tone="warning" data-testid="provider-status">
              {t("notConnectedText")}
            </p>
          ) : null}
          <ul className="m-0 grid list-none gap-3 p-0">
            {ENABLED_PROVIDERS.filter((p) => groupOf(p) === group).map((p) => {
              const c = connections.list.find((x) => x.providerId === p.id && x.state === "connected");
              const account = accounts.find((a) => a.id === p.id);
              return (
                <li key={p.id} className="oc-provider" data-connected={Boolean(c)} data-testid={`provider-${p.id}`}>
                  <div className="grid gap-1">
                    <span className="flex flex-wrap items-center gap-2">
                      <strong>{p.name}</strong>
                      {c ? (
                        <span className="oc-badge" data-tone="success">
                          <CircleCheck size={16} aria-hidden="true" /> {t("connected")}
                        </span>
                      ) : null}
                      {account?.main ? (
                        <span className="oc-badge">
                          <Star size={16} aria-hidden="true" /> {t("main")}
                        </span>
                      ) : null}
                    </span>
                    <span className="text-sm">{t(`about.${p.id}`)}</span>
                    {p.countries ? (
                      <span className="oc-muted text-sm">
                        {t("serves", { destinations: p.destinations!.map((d) => t(`destinations.${d}`)).join(", "), countries: p.countries.map(countryName).join(", ") })}
                      </span>
                    ) : null}
                    {c ? <span className="oc-muted text-sm">{t("connectedMeta", { account: c.accountRef, when: format.dateTime(new Date(c.connectedAt), { dateStyle: "medium" }) })}</span> : null}
                    {account ? (
                      <span className="text-sm" data-testid={`balance-${p.id}`}>
                        {t(account.connected ? "balance" : "balanceDisconnected", { amount: euros(account.balanceCents) })}
                      </span>
                    ) : null}
                  </div>
                  <div className="flex flex-wrap items-center gap-3">
                    {c ? (
                      <>
                        {account && !account.main ? (
                          <form action={setMainAccountAction.bind(null, p.id)}>
                            <Button type="submit" variant="secondary" aria-label={t("makeMainNamed", { provider: p.name })}>
                              {t("makeMain")}
                            </Button>
                          </form>
                        ) : null}
                        <form action={disconnectAction.bind(null, p.id)}>
                          <Button type="submit" variant="secondary" aria-label={t("disconnectNamed", { provider: p.name })}>
                            <Unplug size={16} aria-hidden="true" /> {t("disconnect")}
                          </Button>
                        </form>
                      </>
                    ) : active ? (
                      <Link href={`/settings/payments/connect/${p.id}`} className="oc-btn" data-variant="primary" aria-label={t("connectNamed", { provider: p.name })}>
                        <PlugZap size={16} aria-hidden="true" /> {t("connect")}
                      </Link>
                    ) : (
                      <Button type="button" disabled aria-label={t("connectNamed", { provider: p.name })}>
                        {t("connect")}
                      </Button>
                    )}
                  </div>
                </li>
              );
            })}
          </ul>
          {group === "account" && open.length === 1 ? <p className="oc-muted m-0 text-sm">{t("disconnectHint")}</p> : null}
          {group === "account" && open.length > 1 ? (
            <form action={transferAction} className="grid gap-3 border-t pt-4" data-testid="transfer-form">
              <h3>{t("transferTitle")}</h3>
              <p className="m-0 text-sm">{t("transferText")}</p>
              <div className="grid gap-4 sm:grid-cols-3">
                {(["from", "to"] as const).map((side, i) => (
                  <label key={side} className="oc-field text-sm font-semibold">
                    {t(side)}
                    <select name={side} defaultValue={open[i].id} className="oc-input font-normal">
                      {open.map((a) => (
                        <option key={a.id} value={a.id}>
                          {a.name} ({euros(a.balanceCents)})
                        </option>
                      ))}
                    </select>
                  </label>
                ))}
                <Input id="transfer-amount" name="amount" inputMode="decimal" autoComplete="off" required label={t("amount")} />
              </div>
              <div>
                <Button type="submit">
                  <ArrowRightLeft size={16} aria-hidden="true" /> {t("transfer")}
                </Button>
              </div>
            </form>
          ) : null}
        </Card>
      ))}
      <p className="oc-muted m-0 text-sm">{t("listNote")}</p>
    </>
  );
}
