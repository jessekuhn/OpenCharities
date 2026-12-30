import { CircleAlert } from "lucide-react";
import { getFormatter, getTranslations } from "next-intl/server";
import type { AccountView } from "@/features/payment-settings/accounts";
import { enabledProvider } from "@/features/payment-settings/providers";
import { assignAccounts } from "@/features/pot/accounts";
import type { Payout } from "./run";

/** Where the planned payouts of a run take their money from, if it were paid out now. */
export interface AccountPlan {
  /** Connected money accounts, main account first. */
  accounts: AccountView[];
  /** Account per payout id; a payout that no account can cover is missing. */
  accountOf: ReadonlyMap<string, string>;
}

/** The same assignment the pay-out makes, so the page shows what will really happen. */
export function planAccounts(payouts: readonly Payout[], views: readonly AccountView[]): AccountPlan {
  const accounts = views.filter((a) => a.connected);
  const planned = payouts.filter((p) => p.state === "planned");
  const { assigned } = assignAccounts(planned, new Map(accounts.map((a) => [a.id, a.balanceCents])), accounts.map((a) => a.id));
  return { accounts, accountOf: new Map(assigned.map((a) => [a.payment.id, a.accountId])) };
}

export const accountName = (id: string) => enabledProvider(id)?.name ?? id;

/** The account a planned payout will leave from, or that none holds enough. */
export async function AccountName({ locale, payout, accounts }: { locale: string; payout: Payout; accounts: AccountPlan }) {
  const t = await getTranslations({ locale, namespace: "Runs" });
  const id = accounts.accountOf.get(payout.id);
  if (!id)
    return (
      <span className="flex items-start gap-1 text-sm font-semibold" data-testid={`account-short-${payout.reference}`}>
        <CircleAlert size={16} aria-hidden="true" className="mt-0.5 shrink-0" />
        {payout.accountId ? t("accountShortNamed", { account: accountName(payout.accountId) }) : t("accountShort")}
      </span>
    );
  return (
    <span data-testid={`paid-from-${payout.reference}`}>
      {accountName(id)}
      {accounts.accounts.length > 1 ? <span className="oc-muted text-sm"> · {t(payout.accountId ? "accountChosen" : "accountAutomatic")}</span> : null}
    </span>
  );
}

/** "Paid from" in the run's table: the account a paid payout left, or the choice for a planned one. */
export async function AccountCell({ locale, payout, accounts, paidFrom, form, canPlan }: { locale: string; payout: Payout; accounts: AccountPlan; paidFrom?: string; form: string; canPlan: boolean }) {
  if (payout.state !== "planned") return paidFrom ? <span data-testid={`paid-from-${payout.reference}`}>{accountName(paidFrom)}</span> : "–";
  const chosen = payout.accountId ?? "";
  const gone = chosen !== "" && !accounts.accounts.some((a) => a.id === chosen);
  if (!canPlan || (accounts.accounts.length < 2 && !gone)) return <AccountName locale={locale} payout={payout} accounts={accounts} />;
  const t = await getTranslations({ locale, namespace: "Runs" });
  const format = await getFormatter({ locale });
  return (
    <div className="grid gap-1">
      <select form={form} name={`account:${payout.id}`} defaultValue={chosen} key={chosen} aria-label={t("accountLabel", { reference: payout.reference })} className="oc-input w-full min-w-48 max-w-72 font-normal" data-testid={`account-${payout.reference}`}>
        <option value="">{t("accountAutomaticOption")}</option>
        {accounts.accounts.map((a) => (
          <option key={a.id} value={a.id}>
            {t("accountOption", { account: a.name, balance: format.number(a.balanceCents / 100, { style: "currency", currency: "EUR" }) })}
          </option>
        ))}
        {gone ? <option value={chosen}>{t("accountGone", { account: accountName(chosen) })}</option> : null}
      </select>
      {!chosen || !accounts.accountOf.has(payout.id) ? <AccountName locale={locale} payout={payout} accounts={accounts} /> : null}
    </div>
  );
}
