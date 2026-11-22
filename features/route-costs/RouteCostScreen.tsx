import { getTranslations } from "next-intl/server";
import { Badge, Button, Card, Input } from "@/components/brand";
import { getCurrentUser, hasRole, LoginWall } from "@/features/access";
import { Link } from "@/i18n/routing";
import { compareAt, readNumber, stablecoinConditions, type Condition } from "./compare";
import { defaultRoutes, ROUTE_IDS, STANDARD_AMOUNTS_CENTS, type RouteTable } from "./routes";

export type RouteCostQuery = Record<string, string | undefined>;

type T = Awaited<ReturnType<typeof getTranslations>>;

const money = (cents: number, locale: string) =>
  new Intl.NumberFormat(locale, { style: "currency", currency: "EUR" }).format(cents / 100);
const share = (part: number, whole: number, locale: string) =>
  new Intl.NumberFormat(locale, { style: "percent", minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(part / whole);

/** Builds the route table from the form, falling back to the defaults field by field. */
function routesFromQuery(query: RouteCostQuery): { routes: RouteTable; batch: number } {
  const batch = Math.round(readNumber(query.batch, 1, 500)) || 1;
  const defaults = defaultRoutes(batch);
  const routes = Object.fromEntries(
    ROUTE_IDS.map((id) => [
      id,
      {
        fixedCents: Math.round(readNumber(query[`${id}Fixed`], defaults[id].fixedCents / 100, 1_000) * 100),
        bps: Math.round(readNumber(query[`${id}Pct`], defaults[id].bps / 100, 100) * 100),
      },
    ]),
  ) as RouteTable;
  return { routes, batch };
}

function conditionText(c: Condition, t: T, locale: string): string {
  const route = t(`route.${c.route}`);
  switch (c.kind) {
    case "always_cheaper":
      return t("condition.always", { route });
    case "never_cheaper":
      return t("condition.never", { route });
    case "cheaper_below":
      return t("condition.below", { route, amount: money(c.amountCents, locale) });
    case "cheaper_above":
      return t("condition.above", { route, amount: money(c.amountCents, locale) });
  }
}

/**
 * Objective 3: when is the stablecoin route the cheapest, and when not? Compares
 * the total cost of four routes at the proposal's transfer sizes. Every
 * assumption is on screen and can be changed. Planners only.
 */
export async function RouteCostScreen({ locale, query }: { locale: string; query: RouteCostQuery }) {
  const t = await getTranslations({ locale, namespace: "RouteCosts" });
  const user = await getCurrentUser();
  if (!hasRole(user, "planner")) return <LoginWall locale={locale} next="/route-costs" signedIn={Boolean(user)} />;

  const { routes, batch } = routesFromQuery(query);
  const custom = Math.round(readNumber(query.amount, 0, 1_000_000) * 100);
  const amounts = custom > 0 && !STANDARD_AMOUNTS_CENTS.some((a) => a === custom) ? [...STANDARD_AMOUNTS_CENTS, custom] : [...STANDARD_AMOUNTS_CENTS];
  const results = amounts.map((a) => compareAt(routes, a));
  const conditions = stablecoinConditions(routes);
  const defaults = defaultRoutes(batch);

  return (
    <div className="grid gap-8">
      <section className="grid gap-2">
        <p className="oc-eyebrow m-0">{t("eyebrow")}</p>
        <h1>{t("title")}</h1>
        <p className="oc-lead m-0">{t("lead")}</p>
      </section>

      <section className="oc-on-purple grid gap-6 rounded-2xl bg-brand-purple p-6 text-brand-white md:p-8">
        <h2>{t("verdictTitle")}</h2>
        <div className="grid gap-6 sm:grid-cols-3">
          {results.slice(0, 3).map((r) => (
            <div key={r.amountCents} className="grid gap-1">
              <span className="text-sm uppercase tracking-wide">{t("sending", { amount: money(r.amountCents, locale) })}</span>
              <span className="text-2xl font-bold">{r.cheapest.map((id) => t(`route.${id}`)).join(" / ")}</span>
              <span className="text-sm">
                {t("costOf", {
                  cost: money(r.costs[r.cheapest[0]!], locale),
                  share: share(r.costs[r.cheapest[0]!], r.amountCents, locale),
                })}
              </span>
            </div>
          ))}
        </div>
        <p className="m-0 text-sm">{t("verdictNote")}</p>
      </section>

      <Card className="grid gap-3">
        <h2>{t("tableTitle")}</h2>
        <div className="overflow-x-auto">
          <table className="w-full whitespace-nowrap text-left text-sm">
            <thead>
              <tr>
                <th className="py-2 pr-6">{t("colRoute")}</th>
                {results.map((r) => (
                  <th key={r.amountCents} className="py-2 pr-6">
                    {money(r.amountCents, locale)}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {ROUTE_IDS.map((id) => (
                <tr key={id} className="border-t border-brand-border">
                  <th scope="row" className="py-2 pr-6 font-semibold">
                    {t(`route.${id}`)}
                  </th>
                  {results.map((r) => {
                    const best = r.cheapest.includes(id);
                    return (
                      <td key={r.amountCents} className="py-2 pr-6">
                        <span className={best ? "font-bold" : undefined}>{money(r.costs[id], locale)}</span>{" "}
                        <span className="text-brand-text-muted">({share(r.costs[id], r.amountCents, locale)})</span>{" "}
                        {best ? <Badge tone="success">{t("cheapest")}</Badge> : null}
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>

      <Card accent="mint" className="grid gap-3">
        <h2>{t("conditionsTitle")}</h2>
        <ul className="m-0 grid gap-2 pl-5">
          {conditions.map((c) => (
            <li key={c.route}>{conditionText(c, t, locale)}</li>
          ))}
        </ul>
        <p className="oc-muted m-0 text-sm">{t("conditionsNote")}</p>
      </Card>

      <Card className="grid gap-5">
        <h2>{t("assumptionsTitle")}</h2>
        <p className="m-0">{t("assumptionsLead")}</p>
        <form method="get" className="grid gap-6">
          {ROUTE_IDS.map((id) => (
            <fieldset key={id} className="m-0 grid gap-3 border-0 p-0">
              <legend className="font-semibold">{t(`route.${id}`)}</legend>
              <p className="oc-muted m-0 text-sm">{t(`basis.${id}`)}</p>
              <div className="grid gap-4 sm:grid-cols-2">
                <Input
                  id={`${id}-fixed`}
                  name={`${id}Fixed`}
                  label={t("fixedLabel")}
                  inputMode="decimal"
                  defaultValue={String(routes[id].fixedCents / 100)}
                  hint={t("defaultHint", { value: String(defaults[id].fixedCents / 100) })}
                />
                <Input
                  id={`${id}-pct`}
                  name={`${id}Pct`}
                  label={t("pctLabel")}
                  inputMode="decimal"
                  defaultValue={String(routes[id].bps / 100)}
                  hint={t("defaultHint", { value: String(defaults[id].bps / 100) })}
                />
              </div>
            </fieldset>
          ))}
          <div className="grid gap-4 sm:grid-cols-2">
            <Input id="route-batch" name="batch" label={t("batchLabel")} hint={t("batchHint")} inputMode="numeric" defaultValue={String(batch)} />
            <Input
              id="route-amount"
              name="amount"
              label={t("amountLabel")}
              hint={t("amountHint")}
              inputMode="decimal"
              defaultValue={custom > 0 ? String(custom / 100) : ""}
            />
          </div>
          <div className="flex flex-wrap items-center gap-4">
            <Button type="submit">{t("update")}</Button>
            <Link href="/route-costs">{t("reset")}</Link>
          </div>
        </form>
        <p className="oc-muted m-0 text-sm">{t("sourcesNote")}</p>
      </Card>
    </div>
  );
}
