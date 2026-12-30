import { CircleCheck } from "lucide-react";
import { connection } from "next/server";
import { useTranslations } from "next-intl";
import { getTranslations } from "next-intl/server";
import { Card } from "@/components/brand";
import { BlockList } from "@/features/restrictions/BlockList";
import { getRestrictionCheck } from "@/features/restrictions/get-repository";
import type { Block } from "@/features/restrictions/lists";
import { Link } from "@/i18n/routing";
import { removeRecipientAction, verifyRecipientAction } from "./actions";
import { ChangeLog } from "./ChangeLog";
import { CsvImportForm } from "./CsvImportForm";
import { getRecipientRepository } from "./get-repository";
import { countryName, maskPayoutDetails, payoutMethods } from "./recipient";
import { RecipientForm } from "./RecipientForm";

/** US-03: the recipient list of a fundraiser: add one, import a CSV, edit, remove, and the account change log. */
export async function RecipientsScreen({
  locale,
  fundraiserId,
  notice,
  canVerify,
}: {
  locale: string;
  fundraiserId: string;
  notice?: string;
  /** US-05: approvers and administrators can mark recipients as verified. */
  canVerify: boolean;
}) {
  await connection();
  const t = await getTranslations({ locale, namespace: "Recipients" });
  const repository = getRecipientRepository(fundraiserId);
  const [recipients, changes, check] = await Promise.all([repository.list(), repository.changes(), getRestrictionCheck(fundraiserId)]);

  return (
    <>
      <section className="grid gap-3">
        <h1>{t("title")}</h1>
        <p className="oc-lead m-0">{t("lead")}</p>
      </section>

      {notice === "deleted" || notice === "archived" || notice === "verified" ? (
        <p role="status" className="oc-alert" data-tone="success" data-testid="remove-notice">
          <CircleCheck size={20} aria-hidden="true" className="oc-alert-icon" />
          {t(`${notice}Notice`)}
        </p>
      ) : null}

      <Card className="grid gap-4" data-testid="recipient-list">
        <h2>{t("listTitle", { count: recipients.length })}</h2>
        {recipients.length === 0 ? (
          <p className="oc-muted m-0">{t("empty")}</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="oc-table">
              <thead>
                <tr>
                  <th scope="col">{t("colName")}</th>
                  <th scope="col">{t("colCountry")}</th>
                  <th scope="col">{t("colMethod")}</th>
                  <th scope="col">{t("colAccount")}</th>
                  <th scope="col">{t("colChecks")}</th>
                  <th scope="col">
                    <span className="sr-only">{t("colActions")}</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {recipients.map((r) => (
                  <tr key={r.id}>
                    <td>
                      {r.name}
                      {r.sensitive ? (
                        <span className="oc-badge ml-2" data-tone="warning" data-testid={`sensitive-${r.name}`}>
                          {t("sensitiveBadge")}
                        </span>
                      ) : null}
                    </td>
                    <td>
                      {countryName(r.country)}
                      {r.region ? <span className="oc-muted text-sm"> · {r.region}</span> : null}
                    </td>
                    <td>{payoutMethods(r).map((m) => t(`methods.${m}`)).join(", ")}</td>
                    <td>
                      <code>{maskPayoutDetails(r)}</code>
                    </td>
                    <td data-testid={`checks-${r.name}`}>
                      <RecipientChecks blocks={check(r)} />
                    </td>
                    <td>
                      <div className="flex flex-wrap items-center gap-3">
                        {!r.verifiedAt && canVerify ? (
                          <form action={verifyRecipientAction}>
                            <input type="hidden" name="id" value={r.id} />
                            <button type="submit" className="oc-link-button" aria-label={t("verifyLabel", { name: r.name })}>
                              {t("verify")}
                            </button>
                          </form>
                        ) : null}
                        <Link href={`/recipients/${r.id}`}>{t("edit")}</Link>
                        <form action={removeRecipientAction}>
                          <input type="hidden" name="id" value={r.id} />
                          <button type="submit" className="oc-link-button" aria-label={t("removeLabel", { name: r.name })}>
                            {t("remove")}
                          </button>
                        </form>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      <div className="grid gap-6 lg:grid-cols-2">
        <Card accent="blue" className="grid content-start gap-3">
          <h2>{t("addTitle")}</h2>
          <RecipientForm />
        </Card>
        <Card accent="lavender" className="grid content-start gap-3">
          <h2>{t("csvTitle")}</h2>
          <p className="m-0 text-sm">{t("csvText")}</p>
          <pre className="oc-code m-0 text-sm">{"name,country,region,sensitive,method,iban,wallet_address,mobile_money\nAmina Yusuf,KE,,yes,wallet,,0x…,+254700123456\nJonas Berger,AT,Tyrol,no,bank,AT61 1904 3002 3457 3201,,"}</pre>
          <CsvImportForm />
        </Card>
      </div>

      <Card className="grid gap-4">
        <h2>{t("changeLogTitle")}</h2>
        <p className="m-0 text-sm">{t("changeLogText")}</p>
        <ChangeLog locale={locale} fundraiserId={fundraiserId} changes={changes} showRecipient />
      </Card>
    </>
  );
}

/** US-05: "Clear", or "Blocked" with every list and reason. */
function RecipientChecks({ blocks }: { blocks: readonly Block[] }) {
  const t = useTranslations("Recipients");
  if (blocks.length === 0) {
    return (
      <span className="oc-badge" data-tone="success">
        {t("checksClear")}
      </span>
    );
  }
  return (
    <div className="grid gap-1">
      <span className="oc-badge justify-self-start" data-tone="risk">
        {t("checksBlocked")}
      </span>
      <BlockList blocks={blocks} />
    </div>
  );
}
