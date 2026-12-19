import { CircleCheck } from "lucide-react";
import { connection } from "next/server";
import { getFormatter, getTranslations } from "next-intl/server";
import { Card } from "@/components/brand";
import { getStaffNames } from "@/features/auth";
import { countryName } from "@/features/recipients/recipient";
import { removeEntryAction } from "./actions";
import { EntryForm } from "./EntryForm";
import { getRestrictionRepository } from "./get-repository";
import { describeEntry, LIST_IDS, type RestrictionEntry } from "./lists";

/** US-05: the three restriction lists; administrators edit the own list. */
export async function RestrictionsScreen({
  locale,
  fundraiserId,
  canEdit,
  notice,
}: {
  locale: string;
  fundraiserId: string;
  canEdit: boolean;
  notice?: string;
}) {
  await connection();
  const t = await getTranslations({ locale, namespace: "Restrictions" });
  const format = await getFormatter({ locale });
  const [entries, staffName] = await Promise.all([getRestrictionRepository(fundraiserId).all(), getStaffNames(fundraiserId)]);
  const added = (e: RestrictionEntry) =>
    e.addedAt ? t("addedBy", { name: staffName(e.addedBy ?? ""), at: format.dateTime(new Date(e.addedAt), { dateStyle: "medium", timeStyle: "short" }) }) : "–";

  return (
    <>
      <section className="grid gap-3">
        <h1>{t("title")}</h1>
        <p className="oc-lead m-0">{t("lead")}</p>
      </section>

      {notice === "removed" ? (
        <p role="status" className="oc-alert" data-tone="success" data-testid="restrictions-notice">
          <CircleCheck size={20} aria-hidden="true" className="oc-alert-icon" />
          {t("removedNotice")}
        </p>
      ) : null}

      {LIST_IDS.map((list) => {
        const rows = entries.filter((e) => e.list === list);
        const own = list === "own";
        return (
          <Card key={list} accent={own ? "blue" : "lavender"} className="grid gap-3" data-testid={`list-${list}`}>
            <h2>{own ? t("ownTitle") : t(`sources.${list}`)}</h2>
            <p className="m-0 text-sm">{t(own ? "ownNote" : "fixedNote")}</p>
            {rows.length === 0 ? (
              <p className="oc-muted m-0">{t("empty")}</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="oc-table">
                  <thead>
                    <tr>
                      <th scope="col">{t("colWhat")}</th>
                      {own ? <th scope="col">{t("colCategory")}</th> : null}
                      <th scope="col">{t("colReason")}</th>
                      {own ? <th scope="col">{t("colAdded")}</th> : null}
                      {own && canEdit ? (
                        <th scope="col">
                          <span className="sr-only">{t("colActions")}</span>
                        </th>
                      ) : null}
                    </tr>
                  </thead>
                  <tbody>
                    {rows.map((e) => {
                      const what = describeEntry(e, countryName);
                      return (
                        <tr key={e.id}>
                          <td>{what}</td>
                          {own ? <td>{t(`categories.${e.category ?? "other"}`)}</td> : null}
                          <td>{e.reason || "–"}</td>
                          {own ? <td>{added(e)}</td> : null}
                          {own && canEdit ? (
                            <td>
                              <form action={removeEntryAction}>
                                <input type="hidden" name="id" value={e.id} />
                                <button type="submit" className="oc-link-button" aria-label={t("removeLabel", { what })}>
                                  {t("remove")}
                                </button>
                              </form>
                            </td>
                          ) : null}
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </Card>
        );
      })}

      {canEdit ? (
        <Card accent="blue" className="grid content-start gap-3">
          <h2>{t("addTitle")}</h2>
          <EntryForm />
        </Card>
      ) : null}
    </>
  );
}
