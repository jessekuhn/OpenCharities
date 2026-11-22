import { getTranslations } from "next-intl/server";
import { Badge, Card } from "@/components/brand";
import { getCurrentUser, hasRole, LoginWall } from "@/features/access";
import { errorField, parseRecipientIds, PUBLISHED_RULES, type PlanError } from "@/features/payout-planner";
import { createRunAction } from "./actions";
import { money } from "./format";
import { getRunStore } from "./get-store";
import { loadDirectory } from "./load";
import { PlannerFields } from "./PlannerFields";
import { effectiveNgo, previewRun } from "./service";

export interface PlannerQuery {
  ngo?: string;
  recipients?: string;
  amount?: string;
  refused?: string;
  confirmed?: string;
}

type T = Awaited<ReturnType<typeof getTranslations>>;

export function planErrorMessage(error: PlanError, t: T, locale: string): string {
  switch (error.code) {
    case "ngo_unknown":
      return t("errors.ngo_unknown", { ngoId: error.ngoId });
    case "kyb_not_approved":
      return t("errors.kyb_not_approved", { ngoId: error.ngoId, kybStatus: t(`kyb.${error.kybStatus}`) });
    case "no_recipients":
      return t("errors.no_recipients");
    case "too_many_recipients":
      return t("errors.too_many_recipients", { max: error.max });
    case "recipient_duplicate":
      return t("errors.recipient_duplicate", { ids: error.recipientIds.join(", ") });
    case "recipient_unknown":
      return t("errors.recipient_unknown", { ids: error.recipientIds.join(", ") });
    case "amount_invalid":
      return t("errors.amount_invalid");
    case "amount_over_max":
      return t("errors.amount_over_max", { max: money(error.maxCents, locale) });
    case "amount_over_cap":
      return t("errors.amount_over_cap", { cap: money(error.capCents, locale) });
    case "insufficient_funds":
      return t("errors.insufficient_funds", { balance: money(error.balanceCents, locale), needed: money(error.neededCents, locale) });
    case "confirmation_required":
      return t("errors.confirmation_required", { total: money(error.totalCents, locale), threshold: money(error.thresholdCents, locale) });
    case "beyond_horizon":
      return t("errors.beyond_horizon", { days: error.horizonDays });
  }
}

/** The planning screen. Planners only; everyone else sees a login wall and no form. */
export async function PlanRunScreen({ locale, query }: { locale: string; query: PlannerQuery }) {
  const t = await getTranslations({ locale, namespace: "Planner" });
  const user = await getCurrentUser();
  const rules = PUBLISHED_RULES;

  if (!hasRole(user, "planner")) {
    return (
      <div className="grid gap-8">
        <h1>{t("title")}</h1>
        <LoginWall locale={locale} next="/planner" signedIn={Boolean(user)} />
      </div>
    );
  }

  const store = getRunStore();
  const directory = await loadDirectory();
  const { recipients } = directory;
  // Show KYB decisions taken in this tool, so a freshly approved NGO is labelled approved.
  const ngos = await Promise.all(directory.ngos.map(async (n) => (await effectiveNgo(n, store)) ?? n));
  const pots = (
    await Promise.all(
      ngos.map(async (ngo) => {
        const entries = await store.potEntries(ngo.id);
        const allocated = entries.filter((e) => e.kind === "allocation").reduce((sum, e) => sum - e.amountCents, 0);
        return { ngo, entries: entries.length, balance: await store.potBalanceCents(ngo.id), allocated };
      }),
    )
  ).filter((p) => p.entries > 0);

  // After a refused submit, re-run the same checks to say what went wrong and where.
  let refusal: string | null = null;
  const fieldErrors: { recipients?: string; amount?: string } = {};
  let ngoError: string | undefined;
  if (query.refused) {
    const preview = await previewRun(
      {
        ngoId: query.ngo ?? "",
        recipientIds: parseRecipientIds(query.recipients ?? ""),
        amountPerRecipient: query.amount ?? "",
        confirmedLargeRun: query.confirmed === "1",
      },
      { store, ngos, recipients, now: new Date() },
    );
    if (!preview.ok) {
      refusal = planErrorMessage(preview.error, t, locale);
      const field = errorField(preview.error);
      if (field === "ngo") ngoError = refusal;
      else if (field) fieldErrors[field] = refusal;
    }
  }

  return (
    <div className="grid gap-8">

      <section className="grid gap-3">
        <p className="oc-eyebrow m-0">{t("eyebrow")}</p>
        <h1>{t("title")}</h1>
        <p className="oc-lead m-0">{t("lead")}</p>
      </section>

      <Card accent="lavender" className="grid gap-3">
        <h2>{t("potsTitle")}</h2>
        <div className="overflow-x-auto">
          <table className="w-full text-left">
            <thead>
              <tr>
                <th className="py-1 pr-4">{t("colPot")}</th>
                <th className="py-1 pr-4">{t("colBalance")}</th>
                <th className="py-1 pr-4">{t("colAllocated")}</th>
              </tr>
            </thead>
            <tbody>
              {pots.map((p) => (
                <tr key={p.ngo.id}>
                  <td className="py-1 pr-4">
                    {p.ngo.id} · {p.ngo.name}
                  </td>
                  <td className="py-1 pr-4">{money(p.balance, locale)}</td>
                  <td className="py-1 pr-4">{money(p.allocated, locale)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="oc-muted m-0">{t("potsNote")}</p>
      </Card>

      <Card accent="mint" className="grid gap-2">
        <h2>{t("rulesTitle")}</h2>
        <ul className="m-0 grid gap-1 pl-5">
          <li>{t("ruleCap", { cap: money(rules.dailyCapCents, locale) })}</li>
          <li>{t("ruleMax", { max: money(rules.maxPayoutCents, locale), threshold: money(rules.confirmAboveCents, locale) })}</li>
          <li>{t("ruleCutOff", { time: rules.cutOffTime })}</li>
          <li>{t("ruleWeekend")}</li>
          <li>{t("ruleTimeZone", { zone: rules.timeZone })}</li>
        </ul>
      </Card>

      {refusal ? (
        <Card accent="yellow" role="alert" className="grid gap-2">
          <h2>{t("refusedTitle")}</h2>
          <p className="m-0">{refusal}</p>
          <p className="oc-muted m-0">{t("refusedNothingChanged")}</p>
        </Card>
      ) : null}

      <Card className="grid gap-5">
        <h2>{t("formTitle")}</h2>
        <form action={createRunAction} className="grid gap-5">
          <input type="hidden" name="locale" value={locale} />
          <div className="oc-field">
            <label htmlFor="planner-ngo">{t("ngoLabel")}</label>
            <select
              id="planner-ngo"
              name="ngo"
              defaultValue={query.ngo ?? "NGO-001"}
              className="oc-input"
              aria-invalid={ngoError ? true : undefined}
              aria-describedby={ngoError ? "planner-ngo-error" : undefined}
            >
              {ngos.map((n) => (
                <option key={n.id} value={n.id}>
                  {n.id} · {n.name} ({t(`kyb.${n.kybStatus}`)})
                </option>
              ))}
            </select>
            {ngoError ? (
              <span id="planner-ngo-error" role="alert" className="oc-hint">
                {ngoError}
              </span>
            ) : null}
          </div>
          <PlannerFields
            locale={locale}
            defaults={{ recipients: query.recipients ?? "", amount: query.amount ?? "", confirmed: query.confirmed === "1" }}
            knownRecipientIds={recipients.map((r) => r.id)}
            limits={{ maxPayoutCents: rules.maxPayoutCents, dailyCapCents: rules.dailyCapCents, confirmAboveCents: rules.confirmAboveCents }}
            serverErrors={fieldErrors}
          />
        </form>
        <details>
          <summary>{t("registeredTitle", { count: recipients.length })}</summary>
          <p className="oc-muted">{t("registeredPrivacy")}</p>
          <div className="overflow-x-auto">
            <table className="w-full text-left">
              <thead>
                <tr>
                  <th className="py-1 pr-4">{t("colRecipient")}</th>
                  <th className="py-1 pr-4">{t("colChannel")}</th>
                </tr>
              </thead>
              <tbody>
                {recipients.map((r) => (
                  <tr key={r.id}>
                    <td className="py-1 pr-4">{r.id}</td>
                    <td className="py-1 pr-4">
                      <Badge>{t(`channel.${r.cashOutChannel}`)}</Badge>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </details>
      </Card>
    </div>
  );
}
