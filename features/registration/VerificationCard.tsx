import { getTranslations } from "next-intl/server";
import { Button, Card } from "@/components/brand";
import { getReviewRepository } from "@/features/review/get-repository";
import { canResubmit } from "@/features/review/cases";
import { resubmitAction, simulateVerificationAction } from "./verification-actions";

const STATUSES = ["approved", "review", "rejected"] as const;

/**
 * US-21: on the overview of a registered workspace. While the provider has not
 * answered: the test-mode buttons that simulate its status update. For an
 * individual's project: whether OC has published it yet.
 */
export async function VerificationCard({ locale, fundraiserId, canSimulate, notice }: { locale: string; fundraiserId: string; canSimulate: boolean; notice?: string }) {
  const c = await getReviewRepository().get(fundraiserId);
  if (!c) return null;
  const t = await getTranslations({ locale, namespace: "Register" });
  const known = notice && ["verified_approved", "verified_review", "verified_rejected", "verify_refused", "resubmitted", "resubmit_refused"].includes(notice) ? notice : undefined;
  const unpublished = c.kind === "individual" && !c.published && c.account !== "closed";
  if (c.provider.status !== "pending" && !unpublished && !known && !canResubmit(c)) return null;
  return (
    <Card accent="yellow" className="grid gap-3" data-testid="verification">
      <h2>{t("verificationTitle")}</h2>
      {known ? (
        <p role="status" className="oc-alert m-0" data-tone={known === "verified_approved" || known === "resubmitted" ? "success" : undefined} data-testid="verification-notice">
          {t(`notices.${known}`)}
        </p>
      ) : null}
      {c.provider.status === "pending" ? (
        <>
          <p className="m-0">{t("pendingText", { reference: c.provider.reference })}</p>
          {canSimulate ? (
            <form action={simulateVerificationAction} className="grid gap-2">
              <p className="oc-muted m-0 text-sm">{t("simulateHint")}</p>
              <div className="flex flex-wrap gap-2">
                {STATUSES.map((s) => (
                  <Button key={s} type="submit" name="status" value={s} variant={s === "approved" ? undefined : "secondary"}>
                    {t(`simulate.${s}`)}
                  </Button>
                ))}
              </div>
            </form>
          ) : null}
        </>
      ) : null}
      {canResubmit(c) ? (
        <>
          <p className="m-0">{t("resubmitText")}</p>
          {canSimulate ? (
            <form action={resubmitAction}>
              <Button type="submit">{t("resubmit")}</Button>
            </form>
          ) : null}
        </>
      ) : null}
      {unpublished ? (
        <p className="m-0" data-testid="not-published">
          {t("unpublishedText")}
        </p>
      ) : null}
    </Card>
  );
}
