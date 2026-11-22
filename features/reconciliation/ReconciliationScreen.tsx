import { CircleCheck, Clock, TriangleAlert } from "lucide-react";
import { getTranslations } from "next-intl/server";
import { Badge, Card } from "@/components/brand";
import { getCurrentUser, hasRole, LoginWall } from "@/features/access";
import { Link } from "@/i18n/routing";
import { loadReconciliation } from "./load";
import type { ReconState } from "./reconcile";

const money = (cents: number, locale: string) =>
  new Intl.NumberFormat(locale, { style: "currency", currency: "EUR" }).format(cents / 100);

const TONE: Record<ReconState, "risk" | "info" | "success"> = { break: "risk", pending: "info", matched: "success" };
const ICON = { break: TriangleAlert, pending: Clock, matched: CircleCheck } as const;

/** Pairs what the pot says left with what the payout side says landed, and puts every break first. Planners only. */
export async function ReconciliationScreen({ locale }: { locale: string }) {
  const t = await getTranslations({ locale, namespace: "Reconciliation" });
  const user = await getCurrentUser();
  if (!hasRole(user, "planner")) return <LoginWall locale={locale} next="/reconciliation" signedIn={Boolean(user)} />;

  const lines = await loadReconciliation();
  const count = (state: ReconState) => lines.filter((l) => l.state === state).length;
  const openCents = lines.filter((l) => l.state === "break").reduce((s, l) => s + l.differenceCents, 0);

  return (
    <div className="grid gap-8">
      <section className="grid gap-2">
        <h1>{t("title")}</h1>
        <p className="oc-lead m-0">{t("lead")}</p>
      </section>

      <div className="grid gap-6 sm:grid-cols-3">
        {(["break", "pending", "matched"] as const).map((state) => {
          const Icon = ICON[state];
          return (
            <Card key={state} accent={state === "break" ? "yellow" : state === "matched" ? "mint" : "blue"} className="grid gap-2">
              <div className="flex items-center justify-between gap-3">
                <span className="text-sm font-semibold">{t(`tile.${state}`)}</span>
                <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-brand-lavender text-brand-purple">
                  <Icon size={18} aria-hidden="true" />
                </span>
              </div>
              <p className="m-0 text-3xl font-bold">{count(state)}</p>
              {state === "break" ? <p className="oc-muted m-0 text-sm">{t("openAmount", { amount: money(openCents, locale) })}</p> : null}
            </Card>
          );
        })}
      </div>

      <Card className="grid gap-3">
        <h2>{t("tableTitle")}</h2>
        <div className="overflow-x-auto">
          <table className="w-full whitespace-nowrap text-left text-sm">
            <thead>
              <tr>
                <th className="py-2 pr-4">{t("colReference")}</th>
                <th className="py-2 pr-4">{t("colNgo")}</th>
                <th className="py-2 pr-4">{t("colDate")}</th>
                <th className="py-2 pr-4">{t("colLeft")}</th>
                <th className="py-2 pr-4">{t("colLanded")}</th>
                <th className="py-2 pr-4">{t("colDifference")}</th>
                <th className="py-2 pr-4">{t("colState")}</th>
                <th className="py-2 pr-4">{t("colWhy")}</th>
              </tr>
            </thead>
            <tbody>
              {lines.map((l) => {
                const Icon = ICON[l.state];
                return (
                  <tr key={l.id} className={l.state === "break" ? "bg-brand-coral-tint" : undefined}>
                    <td className="px-2 py-2 pr-4 font-semibold">
                      {l.kind === "run" ? <Link href={`/runs/${l.id}`}>{l.id}</Link> : l.id}
                    </td>
                    <td className="py-2 pr-4">{l.ngoId}</td>
                    <td className="py-2 pr-4">{l.date}</td>
                    <td className="py-2 pr-4">{money(l.paymentSideCents, locale)}</td>
                    <td className="py-2 pr-4">{money(l.payoutSideCents, locale)}</td>
                    <td className="py-2 pr-4">{money(l.differenceCents, locale)}</td>
                    <td className="py-2 pr-4">
                      <Badge tone={TONE[l.state]}>
                        <Icon size={14} aria-hidden="true" />
                        {t(`state.${l.state}`)}
                      </Badge>
                    </td>
                    <td className="min-w-64 whitespace-normal py-2 pr-4">
                      {t(`reason.${l.reason}`)}
                      {l.state === "matched" ? (
                        <>
                          {" "}
                          <Link href={`/reports/${l.id}`}>{t("openReport")}</Link>
                        </>
                      ) : null}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        <p className="oc-muted m-0">{t("sourceNote")}</p>
      </Card>
    </div>
  );
}
