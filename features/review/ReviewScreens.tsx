import { Ban, CircleCheck } from "lucide-react";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { getFormatter, getTranslations } from "next-intl/server";
import { Card } from "@/components/brand";
import { fundraiserName } from "@/features/auth";
import { Link } from "@/i18n/routing";
import { decideAction } from "./actions";
import { allowedActions, isDecided, needsReview, type AccountStatus, type ProviderStatus } from "./cases";
import { getReviewRepository } from "./get-repository";

const PROVIDER_TONE: Record<ProviderStatus, string> = { pending: "info", approved: "success", review: "warning", rejected: "risk" };
const ACCOUNT_TONE: Record<AccountStatus, string> = { active: "success", inactive: "warning", closed: "risk" };
const DONE = ["contacted", "resubmission_requested", "activated", "published", "closed"];
const REFUSED = ["provider_rejected", "already_active", "account_closed", "note_missing", "not_in_review", "not_publishable", "unknown_action"];

/** US-19: cases the provider's automatic check did not settle, for OC admins. */
export async function ReviewQueueScreen({ locale }: { locale: string }) {
  await connection();
  const t = await getTranslations({ locale, namespace: "Review" });
  const format = await getFormatter({ locale });
  const cases = await getReviewRepository().all();
  const open = cases.filter((c) => needsReview(c) && !isDecided(c));
  const decided = cases.filter(isDecided);
  const settled = cases.filter((c) => !needsReview(c) && c.provider.status !== "pending");
  const waiting = cases.filter((c) => c.provider.status === "pending");

  return (
    <>
      <section className="grid gap-3">
        <h1>{t("title")}</h1>
        <p className="oc-lead m-0">{t("lead")}</p>
      </section>
      <Card className="grid gap-4" data-testid="review-queue">
        <h2>{t("openTitle", { count: open.length })}</h2>
        {open.length === 0 ? (
          <p className="oc-muted m-0">{t("empty")}</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="oc-table">
              <thead>
                <tr>
                  <th scope="col">{t("colFundraiser")}</th>
                  <th scope="col">{t("colProvider")}</th>
                  <th scope="col">{t("colAccount")}</th>
                  <th scope="col">{t("colSince")}</th>
                  <th scope="col">{t("colDecisions")}</th>
                </tr>
              </thead>
              <tbody>
                {open.map((c) => (
                  <tr key={c.fundraiserId}>
                    <td>
                      <Link href={`/review/${c.fundraiserId}`}>{fundraiserName(c.fundraiserId)}</Link>
                      {c.kind === "individual" ? (
                        <span className="oc-muted block text-sm" data-testid={`kind-${c.fundraiserId}`}>
                          {t(c.published ? "individualPublished" : "individualUnpublished")}
                        </span>
                      ) : null}
                    </td>
                    <td>
                      <span className="oc-badge" data-tone={PROVIDER_TONE[c.provider.status]}>
                        {t(`provider.${c.provider.status}`)}
                      </span>
                    </td>
                    <td>
                      <span className="oc-badge" data-tone={ACCOUNT_TONE[c.account]}>
                        {t(`account.${c.account}`)}
                      </span>
                    </td>
                    <td>{format.dateTime(new Date(c.provider.at), { dateStyle: "medium" })}</td>
                    <td>{c.decisions.length}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>
      {decided.length > 0 ? (
        <Card accent="lavender" className="grid gap-2" data-testid="review-decided">
          <h2>{t("decidedTitle")}</h2>
          <ul className="m-0 grid gap-1 pl-5">
            {decided.map((c) => (
              <li key={c.fundraiserId}>
                <Link href={`/review/${c.fundraiserId}`}>{fundraiserName(c.fundraiserId)}</Link> · {t(`account.${c.account}`)}
              </li>
            ))}
          </ul>
        </Card>
      ) : null}
      <Card accent="mint" className="grid gap-2">
        <h2>{t("settledTitle")}</h2>
        <p className="m-0 text-sm">{settled.map((c) => fundraiserName(c.fundraiserId)).join(", ") || "–"}</p>
        {waiting.length > 0 ? <p className="m-0 text-sm">{t("waiting", { names: waiting.map((c) => fundraiserName(c.fundraiserId)).join(", ") })}</p> : null}
        <p className="oc-muted m-0 text-sm">{t("individualsNote")}</p>
      </Card>
    </>
  );
}

/** US-19: one case: the provider's reason, the decisions OC may take, and every decision so far. */
export async function ReviewCaseScreen({ locale, fundraiserId, notice }: { locale: string; fundraiserId: string; notice?: string }) {
  await connection();
  const t = await getTranslations({ locale, namespace: "Review" });
  const format = await getFormatter({ locale });
  const c = await getReviewRepository().get(fundraiserId);
  if (!c) notFound();
  const actions = allowedActions(c);
  const when = (iso: string) => format.dateTime(new Date(iso), { dateStyle: "medium", timeStyle: "short" });
  const done = DONE.includes(notice ?? "");
  const refused = REFUSED.includes(notice ?? "");

  return (
    <>
      <section className="grid gap-3">
        <Link href="/review" className="text-sm">
          {t("back")}
        </Link>
        <h1>{fundraiserName(c.fundraiserId)}</h1>
        <p className="m-0 flex flex-wrap gap-2">
          <span className="oc-badge" data-tone={PROVIDER_TONE[c.provider.status]} data-testid="case-provider">
            {t(`provider.${c.provider.status}`)}
          </span>
          <span className="oc-badge" data-tone={ACCOUNT_TONE[c.account]} data-testid="case-account">
            {t(`account.${c.account}`)}
          </span>
          {c.kind === "individual" ? (
            <span className="oc-badge" data-tone={c.published ? "success" : "warning"} data-testid="case-published">
              {t(c.published ? "individualPublished" : "individualUnpublished")}
            </span>
          ) : null}
        </p>
      </section>

      {done || refused ? (
        <div role="status" className="oc-alert" data-tone={done ? "success" : undefined} data-testid="case-notice">
          {done ? <CircleCheck size={20} aria-hidden="true" className="oc-alert-icon" /> : <Ban size={20} aria-hidden="true" className="oc-alert-icon" />}
          <span>{t(done ? `done.${notice}` : `refusals.${notice}`)}</span>
        </div>
      ) : null}

      <Card accent="yellow" className="grid gap-2" data-testid="case-reason">
        <h2>{t("providerTitle")}</h2>
        <p className="m-0">{c.provider.reason || t("noReason")}</p>
        <p className="oc-muted m-0 text-sm">{t("providerMeta", { reference: c.provider.reference, at: when(c.provider.at) })}</p>
      </Card>

      <Card accent="blue" className="grid gap-4" data-testid="case-decide">
        <h2>{t("decideTitle")}</h2>
        {actions.length === 0 ? (
          <p className="m-0">{t(c.account === "closed" ? "closedText" : c.provider.status === "pending" ? "pendingText" : "settledText")}</p>
        ) : (
          <form action={decideAction} className="grid gap-4">
            <input type="hidden" name="fundraiserId" value={c.fundraiserId} />
            <label className="grid gap-1 text-sm font-semibold" htmlFor="note">
              {t("noteLabel")}
              <textarea id="note" name="note" rows={3} className="oc-input font-normal" />
              <span className="oc-muted font-normal">{t("noteHint")}</span>
            </label>
            <div className="flex flex-wrap gap-2">
              {actions.map((a) => (
                <button key={a} type="submit" name="action" value={a} className="oc-btn" data-variant={a === "closed" ? "secondary" : undefined}>
                  {t(`actions.${a}`)}
                </button>
              ))}
            </div>
            {c.provider.status === "rejected" ? (
              <p className="oc-muted m-0 text-sm" data-testid="cannot-activate">
                {t("cannotActivate")}
              </p>
            ) : null}
          </form>
        )}
      </Card>

      <Card className="grid gap-4" data-testid="case-log">
        <h2>{t("logTitle")}</h2>
        {c.decisions.length === 0 ? (
          <p className="oc-muted m-0">{t("noDecisions")}</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="oc-table">
              <thead>
                <tr>
                  <th scope="col">{t("colWhen")}</th>
                  <th scope="col">{t("colWho")}</th>
                  <th scope="col">{t("colDecision")}</th>
                  <th scope="col">{t("colNote")}</th>
                </tr>
              </thead>
              <tbody>
                {[...c.decisions].reverse().map((d) => (
                  <tr key={d.id}>
                    <td>{when(d.at)}</td>
                    <td>{d.byName}</td>
                    <td>{t(`logActions.${d.action}`)}</td>
                    <td>{d.note || "–"}</td>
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
