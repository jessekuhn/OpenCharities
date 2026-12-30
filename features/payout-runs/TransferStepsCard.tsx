import { getFormatter, getTranslations } from "next-intl/server";
import { Card } from "@/components/brand";
import { enabledProvider } from "@/features/payment-settings/providers";
import { moneyIn, type MoneyOptions } from "./money";
import type { Payout } from "./run";
import { formatRate, normalizeSettlement } from "./settlement";
import { transferSteps } from "./transfer-steps";

/** US-26: each step of every paid stablecoin payout, with its own reference and status, all simulated. */
export async function TransferStepsCard({ locale, payouts }: { locale: string; payouts: readonly Payout[] }) {
  const t = await getTranslations({ locale, namespace: "TransferSteps" });
  const format = await getFormatter({ locale });
  const rows = payouts.flatMap((p) => {
    if (!p.settlement || (p.state !== "paid_out" && p.state !== "confirmed")) return [];
    const steps = transferSteps(p, normalizeSettlement(p.settlement, p.route, p.paidOutAt));
    return steps ? [{ payout: p, steps }] : [];
  });
  if (rows.length === 0) return null;
  const num = (v: number, o: MoneyOptions) => format.number(v, o);
  const eur = (cents: number) => moneyIn(num, cents, "EUR");

  return (
    <Card className="grid gap-4" data-testid="transfer-steps">
      <h2>{t("title")}</h2>
      <p className="m-0">{t("lead")}</p>
      {rows.map(({ payout, steps }) => (
        <section key={payout.id} className="grid gap-2" data-testid={`steps-${payout.reference}`}>
          <h3 className="m-0 text-base">
            <code>{payout.reference}</code> · {payout.recipientName}
          </h3>
          <ol className="m-0 grid gap-2 pl-5">
            {steps.map((s) => (
              <li key={s.reference} data-testid={`step-${s.reference}`}>
                <span className="font-semibold">
                  {t(`kinds.${s.kind}`)}
                  {s.providerId ? ` (${enabledProvider(s.providerId)?.name ?? s.providerId})` : ""}
                </span>
                : {moneyIn(num, s.amountMinor, s.currency)}
                <span className="oc-badge ml-2" data-tone="success">
                  {t("completed")}
                </span>
                <span className="oc-badge ml-1" data-tone="warning">
                  {t("simulated")}
                </span>
                <span className="oc-muted block text-sm">
                  {t("reference")} <code>{s.reference}</code>
                  {s.rate ? ` · ${t("rate", { rate: formatRate(s.rate), currency: s.currency })}` : ""}
                  {s.feeCents !== undefined ? ` · ${t("fee", { fee: eur(s.feeCents) })}` : ""}
                  {s.txId ? (
                    <>
                      {" · "}
                      {t("tx")} <code title={s.txId}>{`${s.txId.slice(0, 10)}…${s.txId.slice(-6)}`}</code>
                    </>
                  ) : null}
                </span>
              </li>
            ))}
          </ol>
        </section>
      ))}
    </Card>
  );
}
