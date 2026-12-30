import { FlaskConical } from "lucide-react";
import { connection } from "next/server";
import { headers } from "next/headers";
import { getFormatter, getTranslations } from "next-intl/server";
import { Button, Card } from "@/components/brand";
import { FileInput } from "@/components/ui";
import { fundraiserName, getStaffNames } from "@/features/auth";
import { BarList } from "@/features/dashboard/charts";
import { accountViews } from "@/features/payment-settings/accounts";
import { getProviderConnectionRepository } from "@/features/payment-settings/get-repository";
import { enabledProvider } from "@/features/payment-settings/providers";
import { getPayoutRunRepository } from "@/features/payout-runs/get-repository";
import { reservedCents } from "@/features/payout-runs/run";
import { getPotRepository } from "./get-repository";
import { balanceCents } from "./ledger";
import { TopUpForm } from "./TopUpForm";
import { attachReceiptAction } from "./direct-use-actions";
import { DirectUseCard } from "./DirectUseCard";

const DIRECT_NOTICES = ["recorded", "recorded_no_receipt", "receipt_added", "amount_missing", "amount_invalid", "amount_not_positive", "amount_too_large", "category_invalid", "date_invalid", "date_in_future", "note_too_long", "above_available", "not_test_mode", "account_inactive", "not_connected", "above_account", "document_too_large", "document_type", "document_missing", "not_found"] as const;
const GOOD = ["recorded", "recorded_no_receipt", "receipt_added"];

/** US-02: the fundraiser's pot: balance in euros, every movement with its reference, and the test-mode marker. */
export async function PotScreen({
  locale,
  fundraiserId,
  canPayOut = false,
  notice,
  noticeRef,
}: {
  locale: string;
  fundraiserId: string;
  /** US-25: only administrators and approvers record direct uses. */
  canPayOut?: boolean;
  notice?: string;
  noticeRef?: string;
}) {
  await connection(); // read the pot per request, never at build time
  const h = await headers();
  const origin = `${h.get("x-forwarded-proto") ?? "http"}://${h.get("host") ?? "localhost:3001"}`;
  const t = await getTranslations({ locale, namespace: "Pot" });
  const format = await getFormatter({ locale });
  const [movements, runs, connections] = await Promise.all([getPotRepository(fundraiserId).movements(), getPayoutRunRepository(fundraiserId).list(), getProviderConnectionRepository(fundraiserId).get()]);
  const accounts = accountViews(connections, movements);
  const accountName = (id: string) => enabledProvider(id)?.name ?? id;
  const reserved = reservedCents(runs);
  const staffName = await getStaffNames(fundraiserId);
  const euros = (cents: number) => format.number(cents / 100, { style: "currency", currency: "EUR" });
  const td = await getTranslations({ locale, namespace: "Pot.direct" });
  const shown = DIRECT_NOTICES.find((n) => n === notice);

  return (
    <>
      <section className="grid gap-3">
        <h1>{t("title")}</h1>
        <p className="oc-lead m-0">{t("lead", { fundraiser: fundraiserName(fundraiserId) })}</p>
      </section>
      {shown ? (
        <p role={GOOD.includes(shown) ? "status" : "alert"} className="oc-alert m-0" data-tone={GOOD.includes(shown) ? "success" : undefined} data-testid="direct-notice">
          {td(`notices.${shown}`, { reference: noticeRef ?? "" })}
        </p>
      ) : null}

      <div className="grid gap-6 lg:grid-cols-2">
        <Card accent="yellow" className="grid content-start gap-3" data-testid="pot-balance">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2>{t("balanceTitle")}</h2>
            <span className="oc-badge" data-tone="warning" data-testid="pot-test-mode">
              <FlaskConical size={16} aria-hidden="true" />
              {t("testMode")}
            </span>
          </div>
          <p className="m-0 text-4xl font-semibold" data-testid="pot-balance-amount">
            {euros(balanceCents(movements))}
          </p>
          <p className="m-0 text-sm" data-testid="pot-reserved">
            {t("reserved", { amount: euros(reserved) })}
            <br />
            {t("available", { amount: euros(balanceCents(movements) - reserved) })}
          </p>
          {accounts.length > 0 ? (
            <div className="grid gap-2" data-testid="pot-accounts">
              <h3>{t("accountsTitle")}</h3>
              <BarList
                testId="account-bars"
                rows={accounts.map((a) => ({ key: a.id, label: a.name, detail: a.main ? t("mainAccount") : a.connected ? undefined : t("notConnected"), cents: a.balanceCents, value: euros(a.balanceCents) }))}
              />
            </div>
          ) : (
            <p role="status" className="oc-alert m-0" data-tone="warning" data-testid="pot-no-account">
              {t("noAccount")}
            </p>
          )}
          <p className="oc-muted m-0 text-sm">{t("balanceNote")}</p>
        </Card>

        <Card accent="blue" className="grid content-start gap-3">
          <h2>{t("topUpTitle")}</h2>
          <p className="m-0 text-sm">{t("topUpText")}</p>
          <TopUpForm />
        </Card>
      </div>

      {canPayOut ? <DirectUseCard locale={locale} today={new Date().toISOString().slice(0, 10)} /> : null}

      <Card accent="mint" className="grid gap-2" data-testid="donate-page">
        <h2>{t("donatePageTitle")}</h2>
        <p className="m-0 text-sm">{t("donatePageText")}</p>
        <p className="m-0 text-sm">
          <a href={`${origin}/${locale}/donate/${fundraiserId}`}>{`${origin}/${locale}/donate/${fundraiserId}`}</a>
        </p>
      </Card>

      <Card className="grid gap-4" data-testid="pot-movements">
        <h2>{t("movementsTitle")}</h2>
        {movements.length === 0 ? (
          <p className="oc-muted m-0">{t("noMovements")}</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="oc-table">
              <thead>
                <tr>
                  <th scope="col">{t("colDate")}</th>
                  <th scope="col">{t("colReference")}</th>
                  <th scope="col">{t("colType")}</th>
                  <th scope="col">{t("colBy")}</th>
                  <th scope="col" className="text-right">
                    {t("colAmount")}
                  </th>
                </tr>
              </thead>
              <tbody>
                {movements.map((m) => (
                  <tr key={m.id}>
                    <td>{format.dateTime(new Date(m.createdAt), { dateStyle: "medium", timeStyle: "short" })}</td>
                    <td>
                      <code>{m.reference}</code>
                    </td>
                    <td>
                      {t(`kinds.${m.kind}`)}
                      {m.transfer ? (
                        <span className="oc-muted block text-sm">{t("transferLine", { from: accountName(m.transfer.fromAccountId), to: accountName(m.transfer.toAccountId) })}</span>
                      ) : m.accountId ? (
                        <span className="oc-muted block text-sm">{accountName(m.accountId)}</span>
                      ) : null}
                      {m.directUse ? (
                        <span className="block text-sm" data-testid={`use-${m.reference}`}>
                          {td(`categories.${m.directUse.category}`)} · {format.dateTime(new Date(`${m.directUse.usedOn}T00:00:00Z`), { dateStyle: "medium", timeZone: "UTC" })}
                          {m.directUse.note ? <span className="oc-muted block">{m.directUse.note}</span> : null}
                          {m.directUse.receipt ? (
                            <span className="block">
                              <span className="oc-badge" data-tone="success">
                                {td("receiptOnFile")}
                              </span>{" "}
                              <a href={`/${locale}/pot/receipts/${m.reference}`} target="_blank" rel="noreferrer">
                                {td("open")}
                              </a>{" "}
                              <span className="oc-muted">SHA-256 {m.directUse.receipt.sha256.slice(0, 12)}…</span>
                            </span>
                          ) : (
                            <span className="block">
                              <span className="oc-badge" data-tone="warning">
                                {td("noEvidence")}
                              </span>
                              {canPayOut ? (
                                <form action={attachReceiptAction.bind(null, m.reference)} className="mt-1 flex flex-wrap items-center gap-2">
                                  <FileInput id={`receipt-${m.reference}`} name="receipt" required accept="application/pdf,image/jpeg,image/png" label={td("receiptFile", { reference: m.reference })} hideLabel />
                                  <Button type="submit" variant="secondary">
                                    {td("attach")}
                                  </Button>
                                </form>
                              ) : null}
                            </span>
                          )}
                        </span>
                      ) : null}
                    </td>
                    <td>{m.kind === "donation" ? (m.donorName ?? t("anonymousDonor")) : staffName(m.createdBy)}</td>
                    <td className="text-right tabular-nums">{m.transfer ? t("transferAmount", { amount: euros(m.transfer.cents) }) : euros(m.amountCents)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </>
  );
}
