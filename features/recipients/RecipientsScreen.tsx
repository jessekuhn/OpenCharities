import { CircleCheck } from "lucide-react";
import { connection } from "next/server";
import { getTranslations } from "next-intl/server";
import { Card } from "@/components/brand";
import { Link } from "@/i18n/routing";
import { removeRecipientAction } from "./actions";
import { ChangeLog } from "./ChangeLog";
import { CsvImportForm } from "./CsvImportForm";
import { getRecipientRepository } from "./get-repository";
import { countryName, maskAccount } from "./recipient";
import { RecipientForm } from "./RecipientForm";

/** US-03: the recipient list of a fundraiser: add one, import a CSV, edit, remove, and the account change log. */
export async function RecipientsScreen({ locale, fundraiserId, notice }: { locale: string; fundraiserId: string; notice?: string }) {
  await connection();
  const t = await getTranslations({ locale, namespace: "Recipients" });
  const repository = getRecipientRepository(fundraiserId);
  const [recipients, changes] = await Promise.all([repository.list(), repository.changes()]);

  return (
    <>
      <section className="grid gap-3">
        <h1>{t("title")}</h1>
        <p className="oc-lead m-0">{t("lead")}</p>
      </section>

      {notice === "deleted" || notice === "archived" ? (
        <p role="status" className="oc-alert" data-tone="success" data-testid="remove-notice">
          <CircleCheck size={20} aria-hidden="true" className="oc-alert-icon" />
          {t(notice === "archived" ? "archivedNotice" : "deletedNotice")}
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
                  <th scope="col">
                    <span className="sr-only">{t("colActions")}</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {recipients.map((r) => (
                  <tr key={r.id}>
                    <td>{r.name}</td>
                    <td>{countryName(r.country)}</td>
                    <td>{t(`methods.${r.method}`)}</td>
                    <td>
                      <code>{maskAccount(r)}</code>
                    </td>
                    <td>
                      <div className="flex flex-wrap items-center gap-3">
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
          <pre className="oc-code m-0 text-sm">{"name,country,method,iban,wallet_address\nAmina Yusuf,KE,wallet,,0x…\nJonas Berger,AT,bank,AT61 1904 3002 3457 3201,"}</pre>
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
