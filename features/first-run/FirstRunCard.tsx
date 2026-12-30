import { CircleCheck, Circle, RotateCcw } from "lucide-react";
import { getTranslations } from "next-intl/server";
import { Button, Card } from "@/components/brand";
import { isProviderConnected } from "@/features/payment-settings/get-repository";
import { getPayoutRunRepository } from "@/features/payout-runs/get-repository";
import { getPotRepository } from "@/features/pot/get-repository";
import { balanceCents } from "@/features/pot/ledger";
import { getRecipientRepository } from "@/features/recipients/get-repository";
import { Link } from "@/i18n/routing";
import { getStore } from "@/lib/store";
import { resetDemoWorkspaceAction } from "./actions";
import { firstRunSteps } from "./checklist";
import { DEMO_FUNDRAISER_ID, ensureDemoWorkspace } from "./demo-workspace";

/**
 * US-06: a first-run checklist on the overview, so a newcomer can plan and pay
 * out a run without training. Shown until the workspace's first run is paid out.
 */
export async function FirstRunCard({ locale, fundraiserId, notice }: { locale: string; fundraiserId: string; notice?: string }) {
  const t = await getTranslations({ locale, namespace: "FirstRun" });
  const isDemo = fundraiserId === DEMO_FUNDRAISER_ID;
  if (isDemo) await ensureDemoWorkspace(getStore(), new Date());
  const [connected, movements, recipients, runs] = await Promise.all([
    isProviderConnected(fundraiserId),
    getPotRepository(fundraiserId).movements(),
    getRecipientRepository(fundraiserId).list(),
    getPayoutRunRepository(fundraiserId).list(),
  ]);
  const steps = firstRunSteps({ connected, balanceCents: balanceCents(movements), recipients, runs });
  const allDone = steps.every((s) => s.done);
  const next = steps.find((s) => !s.done);
  // Outside the demo the checklist is for newcomers only: gone once anything was paid out.
  if (!isDemo && steps.some((s) => s.id === "pay_out" && s.done)) return null;

  return (
    <Card accent="mint" className="grid gap-4" data-testid="first-run">
      <h2>{allDone ? t("doneTitle") : t("title")}</h2>
      {allDone ? <p className="m-0">{t("doneText")}</p> : <p className="m-0">{t("lead")}</p>}
      {notice === "reset_done" ? (
        <p role="status" className="oc-alert m-0" data-tone="success">
          {t("resetDone")}
        </p>
      ) : notice === "reset_refused" ? (
        <p role="alert" className="oc-alert m-0">
          {t("resetRefused")}
        </p>
      ) : null}
      <ol className="m-0 grid list-none gap-3 p-0">
        {steps.map((s, i) => (
          <li key={s.id} className="flex items-start gap-3" data-testid={`first-run-${s.id}`} data-done={s.done || undefined}>
            {s.done ? <CircleCheck size={22} aria-hidden="true" className="mt-0.5 shrink-0" /> : <Circle size={22} aria-hidden="true" className="mt-0.5 shrink-0" />}
            <div className="grid gap-1">
              <span className={s === next ? "font-semibold" : undefined}>
                {i + 1}. {t(`steps.${s.id}.title`)}
                <span className="sr-only"> {s.done ? t("doneLabel") : t("openLabel")}</span>
              </span>
              <span className="oc-muted text-sm">{t(isDemo && (s.id === "account" || s.id === "pot" || s.id === "recipients") ? `steps.${s.id}.textDemo` : `steps.${s.id}.text`)}</span>
              {s === next ? (
                <Link href={s.href} className="text-sm font-semibold" data-testid="first-run-next">
                  {t(`steps.${s.id}.action`)} →
                </Link>
              ) : null}
            </div>
          </li>
        ))}
      </ol>
      {isDemo ? (
        <form action={resetDemoWorkspaceAction} className="grid gap-2 border-t pt-3">
          <p className="oc-muted m-0 text-sm">{t("resetText")}</p>
          <div>
            <Button type="submit" variant="secondary">
              <RotateCcw size={16} aria-hidden="true" /> {t("reset")}
            </Button>
          </div>
        </form>
      ) : null}
    </Card>
  );
}
