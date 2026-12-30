import { Ban, CircleCheck } from "lucide-react";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { getFormatter, getTranslations } from "next-intl/server";
import { Card } from "@/components/brand";
import { loadAccounts } from "@/features/payment-settings/accounts";
import { getRecipientRepository } from "@/features/recipients/get-repository";
import { Link } from "@/i18n/routing";
import { getPayoutRunRepository } from "./get-repository";
import { saveBuiltRouteAction } from "./route-actions";
import { completePlan, pathOf, routeRecipient } from "./route-plan";
import { RouteBuilder, type BuilderPayout } from "./RouteBuilder";

const NOTICES = ["route_changed", "routes_unchanged", "routes_some_refused", "connected"] as const;

/** The visual route builder: staff connect the steps the money takes, for one or several payouts of a run. */
export async function RouteBuilderScreen({ locale, fundraiserId, id, canConnect, notice }: { locale: string; fundraiserId: string; id: string; canConnect: boolean; notice?: string }) {
  await connection();
  const run = await getPayoutRunRepository(fundraiserId).get(id);
  if (!run) notFound(); // also for another fundraiser's run (US-01)
  const t = await getTranslations({ locale, namespace: "RouteBuilder" });
  const format = await getFormatter({ locale });
  const [{ connections, accounts: views }, recipients] = await Promise.all([loadAccounts(fundraiserId), getRecipientRepository(fundraiserId).list()]);
  const accounts = views.filter((a) => a.connected).map((a) => ({ id: a.id, name: a.name, balance: format.number(a.balanceCents / 100, { style: "currency", currency: "EUR" }) }));
  const recipientOf = new Map(recipients.map((r) => [r.id, r]));
  const payouts = run.payouts.flatMap((p): BuilderPayout[] => {
    const recipient = recipientOf.get(p.recipientId);
    if (p.state !== "planned" || !recipient) return [];
    const details = routeRecipient(recipient);
    const plan = completePlan(p, details, connections);
    // With a single account there is one box for it, whether or not staff once chose it by name.
    if (accounts.length === 1 && plan.accountId === accounts[0].id) plan.accountId = undefined;
    return [{ id: p.id, reference: p.reference, name: p.recipientName, recipient: details, path: pathOf(plan) }];
  });
  const shown = NOTICES.find((n) => n === notice);
  const good = shown === "route_changed" || shown === "connected";

  return (
    <>
      <section className="grid gap-3">
        <Link href={`/runs/${run.id}`} className="text-sm">
          {t("back", { reference: run.reference })}
        </Link>
        <h1>{t("title")}</h1>
        <p className="oc-lead m-0">{t("lead")}</p>
      </section>
      {shown ? (
        <div role="status" className="oc-alert" data-tone={good ? "success" : undefined} data-testid="builder-notice">
          {good ? <CircleCheck size={20} aria-hidden="true" className="oc-alert-icon" /> : <Ban size={20} aria-hidden="true" className="oc-alert-icon" />}
          <span>{t(`notices.${shown}`)}</span>
        </div>
      ) : null}
      {payouts.length === 0 ? (
        <Card>
          <p className="m-0">{t("nothingPlanned")}</p>
        </Card>
      ) : (
        <RouteBuilder
          // Fresh state after each save, so the list shows what is stored.
          key={payouts.map((p) => p.path.join()).join("|")}
          payouts={payouts}
          connections={connections}
          accounts={accounts}
          canConnect={canConnect}
          connectFrom={`/runs/${run.id}/routes`}
          save={saveBuiltRouteAction.bind(null, run.id)}
        />
      )}
    </>
  );
}
