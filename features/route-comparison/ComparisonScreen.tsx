import { connection } from "next/server";
import { getFormatter, getTranslations } from "next-intl/server";
import { Button, Card, Input } from "@/components/brand";
import { moneyIn, type MoneyOptions } from "@/features/payout-runs/money";
import { formatRate, LOCAL_CURRENCY, SIMULATED_RATES } from "@/features/payout-runs/settlement";
import { parseEuroAmount } from "@/features/pot/ledger";
import { countryName } from "@/features/recipients/recipient";
import { Link } from "@/i18n/routing";
import { compareRoutes, CORRIDORS, type Figure } from "./compare";

const PRESETS = ["50", "500", "5,000"];
const MARK = { tariff_sheet: 1, rate_sheet: 2 } as const;

/** US-12: cost and speed of every route for one corridor and amount, each figure with its source and date. */
export async function ComparisonScreen({ locale, country, amount }: { locale: string; country?: string; amount?: string }) {
  await connection();
  const t = await getTranslations({ locale, namespace: "Compare" });
  const format = await getFormatter({ locale });
  const num = (v: number, o: MoneyOptions) => format.number(v, o);
  const eur = (cents: number) => moneyIn(num, cents, "EUR");
  const day = (iso: string) => format.dateTime(new Date(`${iso}T00:00:00Z`), { dateStyle: "medium", timeZone: "UTC" });

  const corridor = country && CORRIDORS.includes(country) ? country : "UG";
  const parsed = parseEuroAmount(amount ?? "500");
  const cents = parsed.ok ? parsed.cents : 50_000;
  const now = new Date();
  const rows = compareRoutes(corridor, cents, now);
  const currency = LOCAL_CURRENCY[corridor];
  const sources = new Map<number, string>();
  const fig = (f: Figure) => {
    sources.set(MARK[f.source], t(`sources.${f.source}`, { date: day(f.asOf) }));
    return (
      <>
        {eur(f.cents)}
        <sup>
          <a href={`#source-${MARK[f.source]}`} aria-label={t("sourceLabel", { n: MARK[f.source] })}>
            [{MARK[f.source]}]
          </a>
        </sup>
      </>
    );
  };
  const sorted = [...CORRIDORS].sort((a, b) => countryName(a).localeCompare(countryName(b)));

  return (
    <>
      <section className="grid gap-3">
        <h1>{t("title")}</h1>
        <p className="oc-lead m-0">{t("lead")}</p>
      </section>

      <Card accent="blue" className="grid gap-4">
        {/* Keyed by the query, so the fields show the new values after an example link (client navigation keeps old inputs). */}
        <form key={`${corridor}|${amount ?? ""}`} method="get" className="grid gap-4 sm:grid-cols-[1fr_1fr_auto] sm:items-end">
          <label htmlFor="cmp-country" className="grid gap-1 text-sm font-semibold">
            {t("corridor")}
            <select id="cmp-country" name="country" defaultValue={corridor} className="oc-input font-normal">
              {sorted.map((c) => (
                <option key={c} value={c}>
                  {t("corridorOption", { country: countryName(c), currency: LOCAL_CURRENCY[c] })}
                </option>
              ))}
            </select>
          </label>
          <Input id="cmp-amount" name="amount" defaultValue={parsed.ok ? (amount ?? "500") : "500"} inputMode="decimal" label={t("amount")} />
          <div>
            <Button type="submit">{t("compare")}</Button>
          </div>
        </form>
        <p className="m-0 flex flex-wrap gap-3 text-sm">
          {t("presets")}
          {PRESETS.map((p) => (
            <Link key={p} href={{ pathname: "/compare", query: { country: corridor, amount: p } }} data-testid={`preset-${p}`}>
              €{p}
            </Link>
          ))}
        </p>
        {!parsed.ok && amount ? (
          <p role="alert" className="oc-alert m-0">
            {t("amountInvalid")}
          </p>
        ) : null}
      </Card>

      <Card className="grid gap-4" data-testid="comparison">
        <h2>{t("resultTitle", { amount: eur(cents), corridor: `EUR → ${currency}`, country: countryName(corridor) })}</h2>
        <div className="overflow-x-auto">
          <table className="oc-table">
            <thead>
              <tr>
                <th scope="col">{t("colRoute")}</th>
                <th scope="col" className="text-right">{t("colOnRamp")}</th>
                <th scope="col" className="text-right">{t("colNetwork")}</th>
                <th scope="col" className="text-right">{t("colOffRamp")}</th>
                <th scope="col" className="text-right">{t("colFx")}</th>
                <th scope="col" className="text-right">{t("colTotal")}</th>
                <th scope="col" className="text-right">{t("colLanded")}</th>
                <th scope="col">{t("colSpeed")}</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.route} data-testid={`route-${r.route}`}>
                  <th scope="row" className="text-left font-semibold">
                    {t(`routes.${r.route}`)}
                    {r.data && r.cheapest ? (
                      <span className="oc-badge ml-2" data-tone="success">
                        {t("cheapest")}
                      </span>
                    ) : null}
                    {r.data && !r.payable ? <span className="oc-muted block text-sm font-normal">{t("notPayable")}</span> : null}
                  </th>
                  {r.data ? (
                    <>
                      <td className="text-right tabular-nums">{fig(r.onRamp)}</td>
                      <td className="text-right tabular-nums">{fig(r.networkFee)}</td>
                      <td className="text-right tabular-nums">{fig(r.offRamp)}</td>
                      <td className="text-right tabular-nums">{fig(r.fxSpread)}</td>
                      <td className="text-right font-semibold tabular-nums">{eur(r.totalCents)}</td>
                      <td className="text-right tabular-nums">{moneyIn(num, r.landedMinor, r.currency)}</td>
                      <td>
                        {t(`speeds.${r.speed}`)}
                        <sup>
                          <a href="#source-1" aria-label={t("sourceLabel", { n: 1 })}>
                            [1]
                          </a>
                        </sup>
                      </td>
                    </>
                  ) : (
                    <td colSpan={7} className="oc-muted" data-testid={`nodata-${r.route}`}>
                      {t("noData")}
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <ol className="m-0 grid list-none gap-1 p-0 text-sm" aria-label={t("sourcesTitle")}>
          {[...sources.entries()]
            .sort(([a], [b]) => a - b)
            .map(([n, text]) => (
              <li key={n} id={`source-${n}`}>
                [{n}] {text}
              </li>
            ))}
        </ol>
        <p className="oc-muted m-0 text-sm">{t("note", { rate: formatRate(SIMULATED_RATES[currency]), currency })}</p>
      </Card>
    </>
  );
}
