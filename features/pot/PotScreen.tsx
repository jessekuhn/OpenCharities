import { FlaskConical } from "lucide-react";
import { connection } from "next/server";
import { headers } from "next/headers";
import { getFormatter, getTranslations } from "next-intl/server";
import { Card } from "@/components/brand";
import { fundraiserName, getStaffNames } from "@/features/auth";
import { getPayoutRunRepository } from "@/features/payout-runs/get-repository";
import { reservedCents } from "@/features/payout-runs/run";
import { getPotRepository } from "./get-repository";
import { balanceCents } from "./ledger";
import { TopUpForm } from "./TopUpForm";

/** US-02: the fundraiser's pot: balance in euros, every movement with its reference, and the test-mode marker. */
export async function PotScreen({ locale, fundraiserId }: { locale: string; fundraiserId: string }) {
  await connection(); // read the pot per request, never at build time
  const h = await headers();
  const origin = `${h.get("x-forwarded-proto") ?? "http"}://${h.get("host") ?? "localhost:3001"}`;
  const t = await getTranslations({ locale, namespace: "Pot" });
  const format = await getFormatter({ locale });
  const [movements, runs] = await Promise.all([getPotRepository(fundraiserId).movements(), getPayoutRunRepository(fundraiserId).list()]);
  const reserved = reservedCents(runs);
  const staffName = await getStaffNames(fundraiserId);
  const euros = (cents: number) => format.number(cents / 100, { style: "currency", currency: "EUR" });

  return (
    <>
      <section className="grid gap-3">
        <h1>{t("title")}</h1>
        <p className="oc-lead m-0">{t("lead", { fundraiser: fundraiserName(fundraiserId) })}</p>
      </section>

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
          <p className="oc-muted m-0 text-sm">{t("balanceNote")}</p>
        </Card>

        <Card accent="blue" className="grid content-start gap-3">
          <h2>{t("topUpTitle")}</h2>
          <p className="m-0 text-sm">{t("topUpText")}</p>
          <TopUpForm />
        </Card>
      </div>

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
                    <td>{t(`kinds.${m.kind}`)}</td>
                    <td>{m.kind === "donation" ? (m.donorName ?? t("anonymousDonor")) : staffName(m.createdBy)}</td>
                    <td className="text-right tabular-nums">{euros(m.amountCents)}</td>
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
