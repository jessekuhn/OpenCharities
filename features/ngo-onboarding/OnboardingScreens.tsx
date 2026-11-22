import { Check } from "lucide-react";
import { getTranslations } from "next-intl/server";
import { Badge, Card, Input } from "@/components/brand";
import { SubmitButton } from "@/components/forms/SubmitButton";
import { getCurrentUser, hasRole, LoginWall } from "@/features/access";
import { PUBLISHED_RULES } from "@/features/payout-planner";
import { effectiveNgo, getRunStore, loadDirectory, money, timestamp } from "@/features/payout-runs";
import { Link } from "@/i18n/routing";
import type { KybStatus } from "@/lib/oc-api";
import { approveNgoAction } from "./actions";

const TONE: Record<KybStatus, "success" | "warning" | "info"> = { approved: "success", in_review: "warning", submitted: "info" };
const STEPS = ["submitted", "in_review", "approved", "funded"] as const;

/** Every NGO with its onboarding state; the ones still waiting come first. Reviewers only. */
export async function OnboardingListScreen({ locale }: { locale: string }) {
  const t = await getTranslations({ locale, namespace: "Onboarding" });
  const p = await getTranslations({ locale, namespace: "Planner" });
  const user = await getCurrentUser();
  if (!hasRole(user, "reviewer")) return <LoginWall locale={locale} next="/onboarding" signedIn={Boolean(user)} />;

  const store = getRunStore();
  const { ngos } = await loadDirectory();
  const rows = await Promise.all(ngos.map(async (ngo) => ({ ngo: (await effectiveNgo(ngo, store))!, decision: await store.kybDecision(ngo.id) })));
  rows.sort((a, b) => Number(a.ngo.kybStatus === "approved") - Number(b.ngo.kybStatus === "approved") || a.ngo.id.localeCompare(b.ngo.id));

  return (
    <div className="grid gap-8">
      <section className="grid gap-2">
        <h1>{t("listTitle")}</h1>
        <p className="oc-lead m-0">{t("listLead")}</p>
      </section>
      <Card className="overflow-x-auto">
        <table className="w-full text-left text-sm">
          <thead>
            <tr>
              <th className="py-2 pr-4">{t("colNgo")}</th>
              <th className="py-2 pr-4">{t("colCountry")}</th>
              <th className="py-2 pr-4">{t("colStatus")}</th>
              <th className="py-2 pr-4">{t("colDecision")}</th>
            </tr>
          </thead>
          <tbody>
            {rows.map(({ ngo, decision }) => (
              <tr key={ngo.id}>
                <td className="py-2 pr-4">
                  <Link href={`/onboarding/${ngo.id}`}>
                    {ngo.id} · {ngo.name}
                  </Link>
                </td>
                <td className="py-2 pr-4">{ngo.country}</td>
                <td className="py-2 pr-4">
                  <Badge tone={TONE[ngo.kybStatus]}>{p(`kyb.${ngo.kybStatus}`)}</Badge>
                </td>
                <td className="py-2 pr-4">
                  {decision ? t("decidedBy", { name: decision.reviewerName, at: timestamp(decision.decidedAt, locale, PUBLISHED_RULES.timeZone) }) : "–"}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </Card>
    </div>
  );
}

/** One NGO from first contact to approved and funded, with a name on the decision (T2-S2d). Reviewers only. */
export async function OnboardingDetailScreen({ locale, ngoId, result }: { locale: string; ngoId: string; result?: string }) {
  const t = await getTranslations({ locale, namespace: "Onboarding" });
  const pending = await getTranslations({ locale, namespace: "Pending" });
  const p = await getTranslations({ locale, namespace: "Planner" });
  const user = await getCurrentUser();
  if (!hasRole(user, "reviewer")) return <LoginWall locale={locale} next={`/onboarding/${ngoId}`} signedIn={Boolean(user)} />;

  const store = getRunStore();
  const { ngos } = await loadDirectory();
  const ngo = await effectiveNgo(
    ngos.find((n) => n.id === ngoId),
    store,
  );
  if (!ngo) {
    return (
      <div className="grid gap-4">
        <h1>{t("notFoundTitle")}</h1>
        <p className="m-0">{t("notFoundText", { id: ngoId })}</p>
      </div>
    );
  }
  const decision = await store.kybDecision(ngo.id);
  const balance = await store.potBalanceCents(ngo.id);
  const reached = {
    submitted: true,
    in_review: ngo.kybStatus !== "submitted",
    approved: ngo.kybStatus === "approved",
    funded: ngo.kybStatus === "approved" && balance > 0,
  };

  return (
    <div className="grid gap-8">
      <section className="grid gap-2">
        <p className="oc-eyebrow m-0">{t("eyebrow")}</p>
        <h1>
          {ngo.id} · {ngo.name}
        </h1>
        <div>
          <Badge tone={TONE[ngo.kybStatus]}>{p(`kyb.${ngo.kybStatus}`)}</Badge>
        </div>
      </section>

      {result === "approved" ? (
        <Card accent="mint" role="status">
          {t("approvedNotice")}
        </Card>
      ) : null}
      {result === "reviewer_missing" ? (
        <Card accent="yellow" role="alert">
          {t("reviewerMissing")}
        </Card>
      ) : null}

      <Card className="grid gap-4">
        <h2>{t("stepsTitle")}</h2>
        <ol className="m-0 grid list-none gap-3 p-0 sm:grid-cols-4">
          {STEPS.map((step) => (
            <li
              key={step}
              className={[
                "flex items-center gap-2 rounded-xl border border-brand-border px-3 py-2 text-sm",
                reached[step] ? "bg-brand-lavender font-semibold" : "bg-brand-white text-brand-text-muted",
              ].join(" ")}
            >
              {reached[step] ? <Check size={16} aria-hidden="true" /> : null}
              {t(`step.${step}`)}
            </li>
          ))}
        </ol>
        <dl className="m-0 grid gap-x-6 gap-y-2 sm:grid-cols-[max-content_1fr]">
          <dt className="font-semibold">{t("country")}</dt>
          <dd className="m-0">{ngo.country}</dd>
          <dt className="font-semibold">{t("pot")}</dt>
          <dd className="m-0">{money(balance, locale)}</dd>
          <dt className="font-semibold">{t("decision")}</dt>
          <dd className="m-0">
            {decision
              ? t("decidedBy", { name: decision.reviewerName, at: timestamp(decision.decidedAt, locale, PUBLISHED_RULES.timeZone) })
              : ngo.kybStatus === "approved"
                ? t("approvedOnPlatform")
                : t("noDecision")}
          </dd>
        </dl>
      </Card>

      {ngo.kybStatus !== "approved" ? (
        <Card accent="yellow" className="grid gap-4">
          <h2>{t("approveTitle")}</h2>
          <p className="m-0">{t("approveText")}</p>
          <form action={approveNgoAction} className="grid gap-4">
            <input type="hidden" name="locale" value={locale} />
            <input type="hidden" name="ngoId" value={ngo.id} />
            <Input id="reviewer-name" name="reviewerName" label={t("reviewerLabel")} hint={t("reviewerHint")} autoComplete="name" />
            <div>
              <SubmitButton pendingLabel={pending("approving")}>{t("approve")}</SubmitButton>
            </div>
          </form>
        </Card>
      ) : (
        <p className="m-0">
          <Link href={{ pathname: "/planner", query: { ngo: ngo.id } }}>{t("planFromPot")}</Link>
        </p>
      )}
    </div>
  );
}
