import { getFormatter, getTranslations } from "next-intl/server";
import { moneyIn, type MoneyOptions } from "./money";
import { getStepNames } from "./route-text";
import { AccountName, type AccountPlan } from "./AccountCell";
import type { Payout } from "./run";
import { formatRate, settle } from "./settlement";

/**
 * US-07: before pay-out, what will land per payout in the recipient's currency,
 * with the rate and every fee, marked "simulated rate, <date>". The same values
 * are stored on the payout when the run is paid out.
 */
export async function QuoteTable({ locale, payouts, accounts, at }: { locale: string; payouts: readonly Payout[]; accounts: AccountPlan; at: Date }) {
  const t = await getTranslations({ locale, namespace: "Runs" });
  const names = await getStepNames(locale);
  const format = await getFormatter({ locale });
  const num = (v: number, o: MoneyOptions) => format.number(v, o);
  const day = format.dateTime(at, { dateStyle: "medium", timeZone: "UTC" });
  return (
    <div className="overflow-x-auto">
      <table className="oc-table" data-testid="run-quote">
        <thead>
          <tr>
            <th scope="col">{t("colReference")}</th>
            <th scope="col">{t("colRecipient")}</th>
            <th scope="col">{t("colPaidFrom")}</th>
            <th scope="col">{t("colRoute")}</th>
            <th scope="col" className="text-right">{t("quoteSent")}</th>
            <th scope="col">{t("quoteFees")}</th>
            <th scope="col">{t("quoteRate")}</th>
            <th scope="col" className="text-right">{t("quoteLanded")}</th>
          </tr>
        </thead>
        <tbody>
          {payouts.map((p) => {
            const q = settle(p.route, p.amountCents, p.country ?? "", at);
            return (
              <tr key={p.id} data-testid={`quote-${p.reference}`}>
                <td>
                  <code>{p.reference}</code>
                </td>
                <td>{p.recipientName}</td>
                <td>
                  <AccountName locale={locale} payout={p} accounts={accounts} />
                </td>
                <td>
                  {t(`routes.${p.route}`)}
                  {p.walletId ? <span className="oc-muted block text-sm">{names(p).join(" → ")}</span> : null}
                </td>
                <td className="text-right tabular-nums">{moneyIn(num, q.sentCents, "EUR")}</td>
                <td>
                  <ul className="m-0 list-none p-0 text-sm">
                    {q.fees.map((f) => (
                      <li key={f.kind}>
                        {t(`fees.${f.kind}`)}: {moneyIn(num, f.cents, "EUR")}
                      </li>
                    ))}
                  </ul>
                </td>
                <td className="text-sm">
                  {t("rateLine", { rate: formatRate(q.rate), currency: q.currency })}
                  <span className="oc-muted block">{t("simulatedRate", { date: day })}</span>
                </td>
                <td className="text-right font-semibold tabular-nums">{moneyIn(num, q.landedMinor, q.currency)}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
