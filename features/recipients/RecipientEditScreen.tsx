import { connection } from "next/server";
import { notFound } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { CircleCheck } from "lucide-react";
import { getFormatter } from "next-intl/server";
import { Card } from "@/components/brand";
import { getStaffNames } from "@/features/auth";
import { restrictRecipientAction } from "@/features/restrictions/actions";
import { BlockList } from "@/features/restrictions/BlockList";
import { CategorySelect } from "@/features/restrictions/EntryForm";
import { getRestrictionCheck } from "@/features/restrictions/get-repository";
import { Link } from "@/i18n/routing";
import { removeRecipientAction, verifyRecipientAction } from "./actions";
import { ChangeLog } from "./ChangeLog";
import { getRecipientRepository } from "./get-repository";
import { RecipientForm } from "./RecipientForm";

/** US-03: edit one recipient; shows the logged changes to its bank or wallet details. */
export async function RecipientEditScreen({
  locale,
  fundraiserId,
  id,
  notice,
  canVerify,
  canRestrict,
}: {
  locale: string;
  fundraiserId: string;
  id: string;
  notice?: string;
  canVerify: boolean;
  /** US-23: administrators can put this recipient on the organization's restriction list. */
  canRestrict: boolean;
}) {
  await connection();
  const t = await getTranslations({ locale, namespace: "Recipients" });
  const repository = getRecipientRepository(fundraiserId);
  const recipient = await repository.get(id);
  // Another fundraiser's id, an unknown id and an archived recipient all look the same: not found (US-01).
  if (!recipient || recipient.status !== "active") notFound();
  const [changes, check, staffName, format] = await Promise.all([
    repository.changes(id),
    getRestrictionCheck(fundraiserId),
    getStaffNames(fundraiserId),
    getFormatter({ locale }),
  ]);
  const blocks = check(recipient);

  return (
    <>
      <section className="grid gap-3">
        <Link href="/recipients" className="text-sm">
          {t("back")}
        </Link>
        <h1>{t("editTitle", { name: recipient.name })}</h1>
      </section>
      {notice === "restricted" || notice === "category_missing" ? (
        <p role="status" className="oc-alert" data-tone={notice === "restricted" ? "success" : undefined} data-testid="restrict-notice">
          <CircleCheck size={20} aria-hidden="true" className="oc-alert-icon" />
          {t(`${notice}Notice`)}
        </p>
      ) : null}
      {notice === "verified" ? (
        <p role="status" className="oc-alert" data-tone="success" data-testid="verify-notice">
          <CircleCheck size={20} aria-hidden="true" className="oc-alert-icon" />
          {t("verifiedNotice")}
        </p>
      ) : null}
      <Card accent={blocks.length > 0 ? "yellow" : "mint"} className="grid gap-3" data-testid="recipient-checks">
        <h2>{t("checksTitle")}</h2>
        <p className="m-0 text-sm">
          {recipient.verifiedAt
            ? t("verifiedBy", {
                name: staffName(recipient.verifiedBy ?? ""),
                at: format.dateTime(new Date(recipient.verifiedAt), { dateStyle: "medium", timeStyle: "short" }),
              })
            : t("notVerified")}
        </p>
        {blocks.length > 0 ? <BlockList blocks={blocks} /> : <p className="m-0 text-sm">{t("checksClearText")}</p>}
        {!recipient.verifiedAt && canVerify ? (
          <form action={verifyRecipientAction}>
            <input type="hidden" name="id" value={recipient.id} />
            <input type="hidden" name="back" value="edit" />
            <button type="submit" className="oc-btn" data-variant="secondary">
              {t("verifyNamed", { name: recipient.name })}
            </button>
          </form>
        ) : null}
      </Card>
      <Card accent="blue" className="grid gap-4">
        <RecipientForm
          recipient={{
            id: recipient.id,
            name: recipient.name,
            country: recipient.country,
            region: recipient.region,
            sensitive: recipient.sensitive,
            method: recipient.method,
            iban: recipient.iban,
            walletAddress: recipient.walletAddress,
            mobileMoney: recipient.mobileMoney,
          }}
        />
      </Card>
      <Card className="grid gap-4">
        <h2>{t("changeLogTitle")}</h2>
        <ChangeLog locale={locale} fundraiserId={fundraiserId} changes={changes} showRecipient={false} />
      </Card>
      {canRestrict ? (
        <Card accent="yellow" className="grid gap-3" data-testid="restrict-recipient">
          <h2>{t("restrictTitle")}</h2>
          <p className="m-0 text-sm">{t("restrictText")}</p>
          <form action={restrictRecipientAction} className="grid gap-3">
            <input type="hidden" name="recipientId" value={recipient.id} />
            <CategorySelect id="restrict-category" />
            <label className="grid gap-1 text-sm font-semibold" htmlFor="restrict-reason">
              {t("restrictDetails")}
              <input id="restrict-reason" name="reason" className="oc-input font-normal" />
            </label>
            <div>
              <button type="submit" className="oc-btn" data-variant="secondary">
                {t("restrictNamed", { name: recipient.name })}
              </button>
            </div>
          </form>
        </Card>
      ) : null}
      <Card accent="yellow" className="grid gap-3">
        <h2>{t("removeTitle")}</h2>
        <p className="m-0 text-sm">{t("removeText")}</p>
        <form action={removeRecipientAction}>
          <input type="hidden" name="id" value={recipient.id} />
          <button type="submit" className="oc-btn" data-variant="secondary">
            {t("removeNamed", { name: recipient.name })}
          </button>
        </form>
      </Card>
    </>
  );
}
