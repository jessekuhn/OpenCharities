import { Ban, CircleCheck } from "lucide-react";
import { connection } from "next/server";
import { getFormatter, getTranslations } from "next-intl/server";
import { Button, Card } from "@/components/brand";
import { getTeamRepository, type StaffSession } from "@/features/auth";
import { changeRoleAction, removeMemberAction } from "./actions";
import { InviteForm } from "./InviteForm";
import { RenewInvite } from "./RenewInvite";
import { RoleSelect } from "./RoleSelect";

const NOTICES = ["role_changed", "removed", "last_administrator", "not_found"] as const;

/** US-33: the administrator's team screen: members and roles, invitations, and every change with name and time. */
export async function TeamScreen({ locale, staff, notice }: { locale: string; staff: StaffSession; notice?: string }) {
  await connection();
  const t = await getTranslations({ locale, namespace: "Team" });
  const format = await getFormatter({ locale });
  const team = getTeamRepository();
  const [members, log] = await Promise.all([team.members(staff.fundraiserId), team.log(staff.fundraiserId)]);
  const when = (iso?: string) => (iso ? format.dateTime(new Date(iso), { dateStyle: "medium", timeStyle: "short" }) : "");
  const shown = NOTICES.find((n) => n === notice);
  const good = shown === "role_changed" || shown === "removed";

  return (
    <>
      <section className="grid gap-3">
        <h1>{t("title")}</h1>
        <p className="oc-lead m-0">{t("lead")}</p>
      </section>

      {shown ? (
        <div role={good ? "status" : "alert"} className="oc-alert" data-tone={good ? "success" : undefined} data-testid="team-notice">
          {good ? <CircleCheck size={20} aria-hidden="true" className="oc-alert-icon" /> : <Ban size={20} aria-hidden="true" className="oc-alert-icon" />}
          <span>{t(`notices.${shown}`)}</span>
        </div>
      ) : null}

      <Card className="grid gap-4" data-testid="team-members">
        <h2>{t("membersTitle")}</h2>
        <div className="overflow-x-auto">
          <table className="oc-table">
            <thead>
              <tr>
                <th scope="col">{t("colName")}</th>
                <th scope="col">{t("colStatus")}</th>
                <th scope="col">{t("colRole")}</th>
                <th scope="col">{t("colAccess")}</th>
              </tr>
            </thead>
            <tbody>
              {members.map((m) => (
                <tr key={m.id} data-testid={`member-${m.email}`}>
                  <td>
                    <strong>{m.name}</strong>
                    {m.id === staff.accountId ? <span className="oc-muted"> {t("you")}</span> : null}
                    <br />
                    <span className="oc-muted text-sm">{m.email}</span>
                  </td>
                  <td>
                    {m.status === "active" ? (
                      <span className="oc-badge" data-tone="success">
                        {t("statusActive")}
                      </span>
                    ) : (
                      <span className="grid gap-1">
                        <span className="oc-badge" data-tone="warning">
                          {t("statusInvited")}
                        </span>
                        <span className="oc-muted text-sm">{t("expires", { at: when(m.inviteExpiresAt) })}</span>
                      </span>
                    )}
                  </td>
                  <td>
                    <form action={changeRoleAction.bind(null, m.id)} className="flex flex-wrap items-center gap-2">
                      <RoleSelect id={`role-${m.id}`} defaultValue={m.role} label={t("roleFor", { name: m.name })} />
                      <Button type="submit" variant="secondary">
                        {t("saveRole")}
                      </Button>
                    </form>
                  </td>
                  <td>
                    <div className="grid gap-2">
                      {m.status === "invited" ? <RenewInvite memberId={m.id} /> : null}
                      <form action={removeMemberAction.bind(null, m.id)}>
                        <button type="submit" className="oc-link-button text-sm" aria-label={t("removeFor", { name: m.name })}>
                          {m.status === "invited" ? t("withdraw") : t("remove")}
                        </button>
                      </form>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="oc-muted m-0 text-sm">{t("rolesExplained")}</p>
      </Card>

      <Card accent="blue" className="grid content-start gap-3">
        <h2>{t("inviteTitle")}</h2>
        <InviteForm />
      </Card>

      <Card className="grid gap-4" data-testid="team-log">
        <h2>{t("logTitle")}</h2>
        {log.length === 0 ? (
          <p className="oc-muted m-0">{t("noChanges")}</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="oc-table">
              <thead>
                <tr>
                  <th scope="col">{t("colWhen")}</th>
                  <th scope="col">{t("colChange")}</th>
                </tr>
              </thead>
              <tbody>
                {log.map((c) => (
                  <tr key={c.id}>
                    <td>{when(c.at)}</td>
                    <td>
                      {t(`log.${c.action}`, {
                        by: c.byName,
                        name: c.memberName,
                        from: c.from ? t(`roles.${c.from}`) : "",
                        to: c.to ? t(`roles.${c.to}`) : "",
                      })}
                    </td>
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
