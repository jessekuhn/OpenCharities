import { CalendarClock, CircleCheck, TriangleAlert, Users } from "lucide-react";
import { getTranslations } from "next-intl/server";
import { Badge, Card } from "@/components/brand";
import { getCurrentUser, hasRole, LoginWall } from "@/features/access";
import { getRunStore, loadDirectory, money, timestamp } from "@/features/payout-runs";
import { PUBLISHED_RULES } from "@/features/payout-planner";
import { loadReconciliation } from "@/features/reconciliation";
import { Link } from "@/i18n/routing";

/** The planner's home: what sits in the pots, what went out, what landed, and what needs a look. */
export async function DashboardScreen({ locale }: { locale: string }) {
  const t = await getTranslations({ locale, namespace: "Dashboard" });
  const user = await getCurrentUser();
  if (!hasRole(user, "planner")) return <LoginWall locale={locale} next="/dashboard" signedIn={Boolean(user)} />;

  const store = getRunStore();
  const [{ ngos }, runs, recon] = await Promise.all([loadDirectory(), store.listRuns(), loadReconciliation()]);
  const balances = await Promise.all(ngos.map((n) => store.potBalanceCents(n.id)));
  const payouts = (await Promise.all(runs.map((r) => store.listPayouts({ runId: r.id })))).flat();

  const inPots = balances.reduce((s, b) => s + b, 0);
  const allocated = runs.reduce((s, r) => s + r.totalCents, 0);
  const confirmed = payouts.filter((p) => p.state === "confirmed");
  const waiting = payouts.filter((p) => p.state === "delivered");
  const breaks = recon.filter((l) => l.state === "break");
  const recipientsPaid = new Set(payouts.filter((p) => p.state === "delivered" || p.state === "confirmed").map((p) => p.recipientId));
  const nextDate = payouts
    .filter((p) => p.state === "planned")
    .map((p) => p.scheduledDate)
    .sort()[0];

  const kpis = [
    { label: t("kpiInPots"), value: money(inPots, locale) },
    { label: t("kpiAllocated"), value: money(allocated, locale) },
    { label: t("kpiConfirmed"), value: t("ofTotal", { count: confirmed.length, total: payouts.length }) },
    { label: t("kpiBreaks"), value: String(breaks.length) },
  ];
  const tiles = [
    { icon: Users, label: t("tileRecipients"), value: String(recipientsPaid.size), note: t("tileRecipientsNote") },
    { icon: CircleCheck, label: t("tileWaiting"), value: String(waiting.length), note: t("tileWaitingNote") },
    { icon: CalendarClock, label: t("tileNext"), value: nextDate ?? "–", note: t("tileNextNote") },
  ];

  return (
    <div className="grid gap-8">
      <section className="oc-on-purple grid gap-6 rounded-2xl bg-brand-purple p-6 text-brand-white md:p-8">
        <div className="grid gap-2">
          <p className="m-0 text-sm">{t("eyebrow")}</p>
          <h1>{t("title")}</h1>
          <p className="m-0 max-w-3xl">{t("lead")}</p>
        </div>
        <div className="grid gap-6 border-t border-brand-lavender pt-6 sm:grid-cols-2 lg:grid-cols-4">
          {kpis.map((k) => (
            <div key={k.label} className="grid gap-1">
              <span className="text-sm uppercase tracking-wide">{k.label}</span>
              <span className="text-3xl font-bold">{k.value}</span>
            </div>
          ))}
        </div>
        <p className="m-0 text-sm">{t("heroNote")}</p>
      </section>

      <div className="grid gap-6 sm:grid-cols-3">
        {tiles.map((tile) => (
          <Card key={tile.label} className="grid gap-2">
            <div className="flex items-center justify-between gap-3">
              <span className="text-sm font-semibold">{tile.label}</span>
              <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-brand-lavender text-brand-purple">
                <tile.icon size={18} aria-hidden="true" />
              </span>
            </div>
            <p className="m-0 text-3xl font-bold">{tile.value}</p>
            <p className="oc-muted m-0 text-sm">{tile.note}</p>
          </Card>
        ))}
      </div>

      <section className="grid gap-4">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div className="grid gap-1">
            <h2>{t("runsTitle")}</h2>
            <p className="oc-muted m-0">{t("runsLead")}</p>
          </div>
          <Link href="/runs">{t("viewAll")}</Link>
        </div>
        {runs.length === 0 ? (
          <Card accent="lavender">
            {t("runsEmpty")} <Link href="/planner">{t("planFirst")}</Link>
          </Card>
        ) : (
          <div className="grid gap-4 md:grid-cols-2">
            {runs.slice(0, 4).map((run) => {
              const own = payouts.filter((p) => p.runId === run.id);
              return (
                <Card key={run.id} accent="mint" className="grid gap-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <Link href={`/runs/${run.id}`} className="font-semibold">
                      {run.id}
                    </Link>
                    <Badge tone="info">{t("payoutsCount", { count: own.length })}</Badge>
                  </div>
                  <p className="m-0 text-2xl font-bold">{money(run.totalCents, locale)}</p>
                  <p className="oc-muted m-0 text-sm">
                    {run.ngoId} · {timestamp(run.createdAt, locale, PUBLISHED_RULES.timeZone)}
                  </p>
                  <p className="m-0 text-sm">
                    {t("runProgress", {
                      confirmed: own.filter((p) => p.state === "confirmed").length,
                      total: own.length,
                    })}
                  </p>
                </Card>
              );
            })}
          </div>
        )}
      </section>

      <section className="grid gap-4">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div className="grid gap-1">
            <h2>{t("attentionTitle")}</h2>
            <p className="oc-muted m-0">{t("attentionLead")}</p>
          </div>
          <Link href="/reconciliation">{t("openReconciliation")}</Link>
        </div>
        {breaks.length === 0 ? (
          <Card accent="mint">{t("noBreaks")}</Card>
        ) : (
          <Card accent="yellow" className="grid gap-2">
            {breaks.slice(0, 5).map((b) => (
              <p key={b.id} className="m-0 flex flex-wrap items-center gap-2">
                <TriangleAlert size={16} aria-hidden="true" />
                <span className="font-semibold">{b.id}</span>
                <span>
                  {b.ngoId} · {money(b.differenceCents, locale)}
                </span>
              </p>
            ))}
          </Card>
        )}
      </section>
    </div>
  );
}
