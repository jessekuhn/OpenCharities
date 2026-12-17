import { getFormatter, getTranslations } from "next-intl/server";
import { getStaffNames } from "@/features/auth";
import type { AccountChange } from "./repository";

/** US-03: logged changes to bank or wallet details, with who changed them and when. */
export async function ChangeLog({ locale, fundraiserId, changes, showRecipient }: { locale: string; fundraiserId: string; changes: AccountChange[]; showRecipient: boolean }) {
  const t = await getTranslations({ locale, namespace: "Recipients" });
  const format = await getFormatter({ locale });
  const staffName = await getStaffNames(fundraiserId);
  if (changes.length === 0) return <p className="oc-muted m-0">{t("noChanges")}</p>;
  return (
    <div className="overflow-x-auto">
      <table className="oc-table" data-testid="change-log">
        <thead>
          <tr>
            <th scope="col">{t("colChangedAt")}</th>
            {showRecipient ? <th scope="col">{t("colName")}</th> : null}
            <th scope="col">{t("colFrom")}</th>
            <th scope="col">{t("colTo")}</th>
            <th scope="col">{t("colChangedBy")}</th>
          </tr>
        </thead>
        <tbody>
          {changes.map((c) => (
            <tr key={c.id}>
              <td>{format.dateTime(new Date(c.changedAt), { dateStyle: "medium", timeStyle: "short" })}</td>
              {showRecipient ? <td>{c.recipientName}</td> : null}
              <td>
                <code>{c.from}</code>
              </td>
              <td>
                <code>{c.to}</code>
              </td>
              <td>{staffName(c.changedBy)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
