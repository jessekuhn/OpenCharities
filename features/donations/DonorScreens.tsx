import { ArrowDown, ShieldCheck } from "lucide-react";
import { notFound } from "next/navigation";
import { headers } from "next/headers";
import { connection } from "next/server";
import { getFormatter, getTranslations } from "next-intl/server";
import type { ReactNode } from "react";
import { Card, Wordmark } from "@/components/brand";
import { fundraiserName } from "@/features/auth";
import { isProviderConnected } from "@/features/payment-settings/get-repository";
import { isFundraiser } from "@/features/auth/accounts";
import { getReviewRepository } from "@/features/review/get-repository";
import { DonateForm } from "./DonateForm";
import { loadDonation } from "./load";

function DonorFrame({ children }: { children: ReactNode }) {
  return <main className="mx-auto grid w-full max-w-2xl content-start gap-6 px-4 py-10">{children}</main>;
}

/** US-15: public donate page of one fundraiser's pot (simulated payment). */
export async function DonateScreen({ locale, fundraiserId }: { locale: string; fundraiserId: string }) {
  if (!isFundraiser(fundraiserId)) notFound();
  const t = await getTranslations({ locale, namespace: "Donate" });
  // US-21: a project started by an individual is published only after OC's approval.
  await connection();
  const [published, connected] = await Promise.all([getReviewRepository().isPublished(fundraiserId), isProviderConnected(fundraiserId)]);
  return (
    <DonorFrame>
      <Wordmark />
      <section className="grid gap-2">
        <h1>{t("title", { fundraiser: fundraiserName(fundraiserId) })}</h1>
        <p className="oc-lead m-0">{t("lead")}</p>
      </section>
      <Card accent="mint" className="grid gap-4">
        {published && connected ? (
          <DonateForm fundraiserId={fundraiserId} />
        ) : (
          <p className="m-0" data-testid={published ? "not-connected" : "not-published"}>
            {t(published ? "problems.not_connected" : "problems.not_published")}
          </p>
        )}
      </Card>
    </DonorFrame>
  );
}

/** US-15: the donor follows the gift: donation → pot → runs → payouts, recipients by ID only. */
export async function DonationScreen({ locale, token }: { locale: string; token: string }) {
  await connection();
  const t = await getTranslations({ locale, namespace: "Donation" });
  const format = await getFormatter({ locale });
  const d = await loadDonation(token);
  const euros = (cents: number) => format.number(cents / 100, { style: "currency", currency: "EUR" });
  if (!d) {
    return (
      <DonorFrame>
        <Wordmark />
        <h1>{t("title")}</h1>
        <p className="oc-lead m-0" data-testid="donation-unknown">
          {t("unknown")}
        </p>
      </DonorFrame>
    );
  }
  const h = await headers();
  const origin = `${h.get("x-forwarded-proto") ?? "http"}://${h.get("host") ?? "localhost:3001"}`;
  const share = d.amountCents > 0 ? Math.floor((d.provenCents / d.amountCents) * 100) : 0;
  const runs = [...new Set(d.payouts.map((p) => p.runReference))];
  const step = (title: string, body: ReactNode, testId: string) => (
    <Card className="grid gap-2" data-testid={testId}>
      <h2 className="text-lg">{title}</h2>
      {body}
    </Card>
  );
  const arrow = <ArrowDown size={20} aria-hidden="true" className="justify-self-center" />;

  return (
    <DonorFrame>
      <Wordmark />
      <section className="grid gap-2">
        <h1>{t("title")}</h1>
        <p className="oc-lead m-0">{t("lead", { fundraiser: d.fundraiser })}</p>
        <p className="m-0 text-2xl font-semibold" data-testid="donation-proven">
          {t("proven", { share, proven: euros(d.provenCents), amount: euros(d.amountCents) })}
        </p>
      </section>

      {step(t("stepDonation"), <p className="m-0">{t("donationText", { amount: euros(d.amountCents), reference: d.reference, at: format.dateTime(new Date(d.at), { dateStyle: "medium" }) })}</p>, "step-donation")}
      {arrow}
      {step(
        t("stepPot"),
        <p className="m-0">{t("potText", { fundraiser: d.fundraiser, inPot: euros(d.inPotCents) })}</p>,
        "step-pot",
      )}
      {arrow}
      {step(
        t("stepRuns"),
        d.payouts.length === 0 ? (
          <p className="oc-muted m-0">{t("noRuns")}</p>
        ) : (
          <>
            <p className="m-0">{t("runsText", { runs: runs.join(", "), count: d.payouts.length })}</p>
            <div className="overflow-x-auto">
              <table className="oc-table">
                <thead>
                  <tr>
                    <th scope="col">{t("colPayout")}</th>
                    <th scope="col">{t("colRecipient")}</th>
                    <th scope="col" className="text-right">
                      {t("colFromYou")}
                    </th>
                    <th scope="col">{t("colState")}</th>
                    <th scope="col">{t("colProof")}</th>
                  </tr>
                </thead>
                <tbody>
                  {d.payouts.map((p) => (
                    <tr key={p.payoutReference} data-testid={`traced-${p.payoutReference}`}>
                      <td>
                        <code>{p.payoutReference}</code> <span className="oc-muted text-sm">· {p.runReference}</span>
                      </td>
                      <td>
                        <span className="inline-flex items-center gap-1">
                          <ShieldCheck size={16} aria-hidden="true" />
                          {t("recipientId", { id: p.recipientId })}
                        </span>
                      </td>
                      <td className="text-right tabular-nums">{euros(p.cents)}</td>
                      <td>{t(`states.${p.state}`)}</td>
                      <td>{p.proofTypes.length ? p.proofTypes.map((x) => t(`proofs.${x}`)).join(", ") : t("noProof")}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        ),
        "step-payouts",
      )}
      {Object.keys(d.proofLinks).length > 0 ? (
        <Card accent="mint" className="grid gap-2" data-testid="share-proof">
          <h2 className="text-lg">{t("shareTitle")}</h2>
          <p className="m-0 text-sm">{t("shareText")}</p>
          <ul className="m-0 grid gap-1 pl-5">
            {Object.entries(d.proofLinks).map(([run, token]) => (
              <li key={run}>
                {t("shareLink", { run })}:{" "}
                <a href={`/${locale}/proof/${token}`} data-testid={`share-${run}`}>{`${origin}/${locale}/proof/${token}`}</a>
              </li>
            ))}
          </ul>
        </Card>
      ) : null}
      {d.directUses.length > 0 ? (
        <Card className="grid gap-2" data-testid="step-direct-uses">
          <h2 className="text-lg">{t("stepDirect")}</h2>
          <p className="m-0">{t("directText", { fundraiser: d.fundraiser })}</p>
          <ul className="m-0 grid gap-2 pl-5">
            {d.directUses.map((u) => (
              <li key={u.reference} data-testid={`direct-${u.reference}`}>
                <code>{u.reference}</code> · {t(`categories.${u.category}`)} · {euros(u.cents)} ·{" "}
                <span className="oc-badge" data-tone={u.receiptOnFile ? "success" : "warning"}>
                  {t(u.receiptOnFile ? "directReceipt" : "directNoEvidence")}
                </span>
              </li>
            ))}
          </ul>
        </Card>
      ) : null}
      <p className="oc-muted m-0 text-sm">{t("note")}</p>
    </DonorFrame>
  );
}
