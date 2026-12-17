import { connection } from "next/server";
import { notFound } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { Card } from "@/components/brand";
import { Link } from "@/i18n/routing";
import { removeRecipientAction } from "./actions";
import { ChangeLog } from "./ChangeLog";
import { getRecipientRepository } from "./get-repository";
import { RecipientForm } from "./RecipientForm";

/** US-03: edit one recipient; shows the logged changes to its bank or wallet details. */
export async function RecipientEditScreen({ locale, fundraiserId, id }: { locale: string; fundraiserId: string; id: string }) {
  await connection();
  const t = await getTranslations({ locale, namespace: "Recipients" });
  const repository = getRecipientRepository(fundraiserId);
  const recipient = await repository.get(id);
  // Another fundraiser's id, an unknown id and an archived recipient all look the same: not found (US-01).
  if (!recipient || recipient.status !== "active") notFound();
  const changes = await repository.changes(id);

  return (
    <>
      <section className="grid gap-3">
        <Link href="/recipients" className="text-sm">
          {t("back")}
        </Link>
        <h1>{t("editTitle", { name: recipient.name })}</h1>
      </section>
      <Card accent="blue" className="grid gap-4">
        <RecipientForm
          recipient={{
            id: recipient.id,
            name: recipient.name,
            country: recipient.country,
            method: recipient.method,
            iban: recipient.iban,
            walletAddress: recipient.walletAddress,
          }}
        />
      </Card>
      <Card className="grid gap-4">
        <h2>{t("changeLogTitle")}</h2>
        <ChangeLog locale={locale} fundraiserId={fundraiserId} changes={changes} showRecipient={false} />
      </Card>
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
