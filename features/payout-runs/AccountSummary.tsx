import { Ban } from "lucide-react";
import { getFormatter, getTranslations } from "next-intl/server";
import type { AccountPlan } from "./AccountCell";
import type { Payout } from "./run";

/** Before pay-out: what the run takes from each money account and what is left there. */
export async function AccountSummary({ locale, payouts, accounts }: { locale: string; payouts: readonly Payout[]; accounts: AccountPlan }) {
  const t = await getTranslations({ locale, namespace: "Runs" });
  const format = await getFormatter({ locale });
  const euros = (cents: number) => format.number(cents / 100, { style: "currency", currency: "EUR" });
  const short = payouts.filter((p) => !accounts.accountOf.has(p.id)).length;
  return (
    <section className="grid gap-2" data-testid="run-accounts">
      <h3>{t("accountsTitle")}</h3>
      {accounts.accounts.length > 1 ? <p className="m-0 text-sm">{t("accountsText")}</p> : null}
      <div className="overflow-x-auto">
        <table className="oc-table">
          <thead>
            <tr>
              <th scope="col">{t("colAccount")}</th>
              <th scope="col" className="text-right">{t("colPayouts")}</th>
              <th scope="col" className="text-right">{t("colInAccount")}</th>
              <th scope="col" className="text-right">{t("colRunTakes")}</th>
              <th scope="col" className="text-right">{t("colLeft")}</th>
            </tr>
          </thead>
          <tbody>
            {accounts.accounts.map((a) => {
              const own = payouts.filter((p) => accounts.accountOf.get(p.id) === a.id);
              const takes = own.reduce((sum, p) => sum + p.amountCents, 0);
              return (
                <tr key={a.id} data-testid={`run-account-${a.id}`}>
                  <td>
                    {a.name}
                    {a.main ? <span className="oc-muted text-sm"> · {t("mainAccount")}</span> : null}
                  </td>
                  <td className="text-right tabular-nums">{own.length}</td>
                  <td className="text-right tabular-nums">{euros(a.balanceCents)}</td>
                  <td className="text-right font-semibold tabular-nums">{euros(takes)}</td>
                  <td className="text-right tabular-nums">{euros(a.balanceCents - takes)}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      {short > 0 ? (
        <div role="status" className="oc-alert" data-tone="warning" data-testid="run-accounts-short">
          <Ban size={20} aria-hidden="true" className="oc-alert-icon" />
          <span>{t("accountsShort", { count: short })}</span>
        </div>
      ) : null}
    </section>
  );
}
