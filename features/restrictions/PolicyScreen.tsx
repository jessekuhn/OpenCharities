import { CircleCheck } from "lucide-react";
import { connection } from "next/server";
import { getFormatter, getTranslations } from "next-intl/server";
import { Card } from "@/components/brand";
import { fundraiserName } from "@/features/auth";
import { allFundraisers, OC_FUNDRAISER_ID } from "@/features/auth/accounts";
import { countryName } from "@/features/recipients/recipient";
import { endExceptionAction } from "./exception-actions";
import { ExceptionForm } from "./ExceptionForm";
import { isExceptionActive } from "./exceptions";
import { getExceptionRepository } from "./get-repository";
import { describeEntry, FIXED_ENTRIES } from "./lists";

/** US-30: the two global lists for OC admins: the legal list (no exceptions) and the OC policy list with exceptions. */
export async function PolicyScreen({ locale, notice }: { locale: string; notice?: string }) {
  await connection();
  const t = await getTranslations({ locale, namespace: "Policy" });
  const format = await getFormatter({ locale });
  const exceptions = await getExceptionRepository().all();
  const now = new Date();
  const label = (id: string) => {
    const e = FIXED_ENTRIES.find((x) => x.id === id);
    return e ? describeEntry(e, countryName) : id;
  };
  const day = (iso: string) => format.dateTime(new Date(iso), { dateStyle: "medium", timeZone: "UTC" });
  const policy = FIXED_ENTRIES.filter((e) => e.list === "oc_policy");

  return (
    <>
      <section className="grid gap-3">
        <h1>{t("title")}</h1>
        <p className="oc-lead m-0">{t("lead")}</p>
      </section>
      {notice === "ended" ? (
        <p role="status" className="oc-alert" data-tone="success">
          <CircleCheck size={20} aria-hidden="true" className="oc-alert-icon" />
          {t("endedNotice")}
        </p>
      ) : null}

      <Card accent="yellow" className="grid gap-3" data-testid="legal-list">
        <h2>{t("legalTitle")}</h2>
        <p className="m-0 text-sm">{t("legalText")}</p>
        <ul className="m-0 grid gap-1 pl-5 text-sm">
          {FIXED_ENTRIES.filter((e) => e.list === "legal").map((e) => (
            <li key={e.id}>
              <strong>{describeEntry(e, countryName)}</strong>: {e.reason}
            </li>
          ))}
        </ul>
      </Card>

      <Card accent="lavender" className="grid gap-3">
        <h2>{t("policyTitle")}</h2>
        <ul className="m-0 grid gap-1 pl-5 text-sm">
          {policy.map((e) => (
            <li key={e.id}>
              <strong>{describeEntry(e, countryName)}</strong>: {e.reason}
            </li>
          ))}
        </ul>
      </Card>

      <Card accent="blue" className="grid content-start gap-3">
        <h2>{t("grantTitle")}</h2>
        <ExceptionForm
          entries={policy.map((e) => ({ id: e.id, label: describeEntry(e, countryName) }))}
          fundraisers={allFundraisers().filter((f) => f.id !== OC_FUNDRAISER_ID)}
        />
      </Card>

      <Card className="grid gap-4" data-testid="exception-list">
        <h2>{t("listTitle")}</h2>
        {exceptions.length === 0 ? (
          <p className="oc-muted m-0">{t("empty")}</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="oc-table">
              <thead>
                <tr>
                  <th scope="col">{t("colId")}</th>
                  <th scope="col">{t("colEntry")}</th>
                  <th scope="col">{t("colFundraiser")}</th>
                  <th scope="col">{t("colReason")}</th>
                  <th scope="col">{t("colEnds")}</th>
                  <th scope="col">{t("colStatus")}</th>
                  <th scope="col">{t("colGranted")}</th>
                </tr>
              </thead>
              <tbody>
                {exceptions.map((e) => {
                  const active = isExceptionActive(e, now);
                  return (
                    <tr key={e.id} data-testid={`exception-${e.id}`}>
                      <td>
                        <code>{e.id}</code>
                      </td>
                      <td>{label(e.entryId)}</td>
                      <td>{fundraiserName(e.fundraiserId)}</td>
                      <td>{e.reason}</td>
                      <td>{day(`${e.endsOn}T00:00:00.000Z`)}</td>
                      <td>
                        <span className="oc-badge" data-tone={active ? "success" : undefined}>
                          {active ? t("active") : e.endedAt ? t("endedEarly", { name: e.endedByName ?? "" }) : t("expired")}
                        </span>
                        {active ? (
                          <form action={endExceptionAction} className="mt-1">
                            <input type="hidden" name="id" value={e.id} />
                            <button type="submit" className="oc-link-button text-sm">
                              {t("endNow")}
                            </button>
                          </form>
                        ) : null}
                      </td>
                      <td>
                        {e.grantedByName}, {format.dateTime(new Date(e.grantedAt), { dateStyle: "medium", timeStyle: "short" })}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </>
  );
}
