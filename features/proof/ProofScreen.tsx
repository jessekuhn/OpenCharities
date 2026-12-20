import { ShieldCheck } from "lucide-react";
import { connection } from "next/server";
import { getFormatter, getTranslations } from "next-intl/server";
import { Card, Wordmark } from "@/components/brand";
import { countryName } from "@/features/recipients/recipient";
import { loadProof } from "./load";

/** US-14: public, read-only proof of one run for donors. Sensitive recipients show only ID and country. */
export async function ProofScreen({ locale, token }: { locale: string; token: string }) {
  await connection();
  const t = await getTranslations({ locale, namespace: "Proof" });
  const tk = await getTranslations({ locale, namespace: "Proofs.kinds" });
  const format = await getFormatter({ locale });
  const proof = await loadProof(token);
  const euros = (cents: number) => format.number(cents / 100, { style: "currency", currency: "EUR" });
  const when = (iso: string | null) => (iso ? format.dateTime(new Date(iso), { dateStyle: "medium" }) : "–");

  return (
    <main className="mx-auto grid w-full max-w-3xl content-start gap-6 px-4 py-10">
      <Wordmark />
      {!proof ? (
        <section className="grid gap-2">
          <h1>{t("title")}</h1>
          <p className="oc-lead m-0" data-testid="proof-unknown">
            {t("unknown")}
          </p>
        </section>
      ) : (
        <>
          <section className="grid gap-2">
            <h1>{t("runTitle", { fundraiser: proof.fundraiser, reference: proof.runReference })}</h1>
            <p className="oc-lead m-0">
              {t("lead", {
                count: proof.payouts.length,
                total: euros(proof.payouts.reduce((sum, p) => sum + p.amountCents, 0)),
                at: when(proof.createdAt),
              })}
            </p>
          </section>
          <Card className="grid gap-4" data-testid="proof-payouts">
            <div className="overflow-x-auto">
              <table className="oc-table">
                <thead>
                  <tr>
                    <th scope="col">{t("colReference")}</th>
                    <th scope="col">{t("colRecipient")}</th>
                    <th scope="col">{t("colCountry")}</th>
                    <th scope="col" className="text-right">
                      {t("colAmount")}
                    </th>
                    <th scope="col">{t("colState")}</th>
                    <th scope="col">{t("colProof")}</th>
                  </tr>
                </thead>
                <tbody>
                  {proof.payouts.map((p) => (
                    <tr key={p.reference} data-testid={`proof-${p.reference}`}>
                      <td>
                        <code>{p.reference}</code>
                      </td>
                      <td>
                        <span className="inline-flex items-center gap-1">
                          <ShieldCheck size={16} aria-hidden="true" />
                          {t("protected", { id: p.recipientId })}
                        </span>
                      </td>
                      <td>{countryName(p.country)}</td>
                      <td className="text-right tabular-nums">{euros(p.amountCents)}</td>
                      <td>
                        {t(`states.${p.state}`)}
                        {p.confirmedAt ? <span className="oc-muted block text-sm">{when(p.confirmedAt)}</span> : null}
                        {p.documents.map((d) => (
                          <a key={d.id} href={`/${locale}/proof/${token}/documents/${d.id}`} target="_blank" rel="noreferrer" className="block text-sm" data-testid={`proof-doc-${d.id}`}>
                            {t("document", { name: d.name })}
                          </a>
                        ))}
                      </td>
                      <td data-testid={`proof-types-${p.reference}`}>{p.proofTypes.length ? p.proofTypes.map((k) => tk(k)).join(", ") : t("noProof")}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <p className="oc-muted m-0 text-sm">{t("privacyNote")}</p>
          </Card>
        </>
      )}
    </main>
  );
}
