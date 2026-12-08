import { getFormatter, getTranslations } from "next-intl/server";
import { getPotRepository } from "@/features/pot/get-repository";
import { balanceCents } from "@/features/pot/ledger";
import { getPayoutRunRepository } from "./get-repository";
import { reservedCents } from "./run";

/** Balance, reserved for planned payouts (US-04), and what is still available. */
export async function potFigures(fundraiserId: string) {
  const [movements, runs] = await Promise.all([getPotRepository(fundraiserId).movements(), getPayoutRunRepository(fundraiserId).list()]);
  const balance = balanceCents(movements);
  const reserved = reservedCents(runs);
  return { balance, reserved, available: balance - reserved };
}

export async function PotSummary({ locale, fundraiserId }: { locale: string; fundraiserId: string }) {
  const t = await getTranslations({ locale, namespace: "Runs" });
  const format = await getFormatter({ locale });
  const { balance, reserved, available } = await potFigures(fundraiserId);
  const euros = (cents: number) => format.number(cents / 100, { style: "currency", currency: "EUR" });
  return (
    <dl className="m-0 grid gap-x-8 gap-y-2 sm:grid-cols-[max-content_1fr]" data-testid="pot-summary">
      <dt className="font-semibold">{t("balance")}</dt>
      <dd className="m-0 tabular-nums">{euros(balance)}</dd>
      <dt className="font-semibold">{t("reserved")}</dt>
      <dd className="m-0 tabular-nums" data-testid="pot-reserved">
        {euros(reserved)}
      </dd>
      <dt className="font-semibold">{t("available")}</dt>
      <dd className="m-0 tabular-nums" data-testid="pot-available">
        {euros(available)}
      </dd>
    </dl>
  );
}
