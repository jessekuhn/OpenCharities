import { connection } from "next/server";
import { getFormatter, getTranslations } from "next-intl/server";
import type { ReactNode } from "react";
import { Button, Card, Input, Wordmark } from "@/components/brand";
import { getRecipientRepository } from "@/features/recipients/get-repository";
import { Link } from "@/i18n/routing";
import { CodeForm } from "./CodeForm";
import { ConfirmButton } from "./ConfirmButton";
import { findReceipt, locate } from "./confirm";
import { uploadReceiptDocumentAction } from "./upload-actions";

const UPLOAD_NOTICES = ["uploaded", "document_missing", "document_too_large", "document_type", "too_many", "not_found"] as const;
import { ReceiptResult } from "./ReceiptResult";

/** Narrow, phone-first frame for recipients (no cockpit navigation, no sign-in). */
function RecipientFrame({ title, lead, children }: { title: string; lead: string; children: ReactNode }) {
  return (
    <main className="mx-auto grid w-full max-w-md content-start gap-6 px-4 py-10">
      <Wordmark />
      <section className="grid gap-2">
        <h1>{title}</h1>
        <p className="oc-lead m-0">{lead}</p>
      </section>
      {children}
    </main>
  );
}

/** US-13: opened from the link in the SMS. Shows the payment and one button. */
export async function ConfirmLinkScreen({ locale, token, notice }: { locale: string; token: string; notice?: string }) {
  await connection();
  const t = await getTranslations({ locale, namespace: "Confirm" });
  const format = await getFormatter({ locale });
  const found = await findReceipt({ kind: "token", value: token });

  if (!found || (found.payout.state !== "paid_out" && found.payout.state !== "confirmed")) {
    return (
      <RecipientFrame title={t("title")} lead={t("leadUnknown")}>
        <ReceiptResult state={{ status: "not_found" }} />
        <Link href="/confirm">{t("useCodeInstead")}</Link>
      </RecipientFrame>
    );
  }
  const { payout, receipt } = found;
  // US-29: the recipient organization adds proof in the form its funders ask for.
  const ref = await locate({ kind: "token", value: token });
  const recipient = ref ? await getRecipientRepository(ref.fundraiserId).get(payout.recipientId) : null;
  const sensitive = !recipient || recipient.sensitive === true;
  const shownNotice = UPLOAD_NOTICES.find((n) => n === notice);
  const when = (iso: string) => format.dateTime(new Date(iso), { dateStyle: "medium", timeStyle: "short" });
  const mine = (payout.documents ?? []).filter((d) => d.uploadedBy === "recipient");
  return (
    <RecipientFrame title={t("title")} lead={payout.state === "confirmed" ? t("leadDone") : t("lead")}>
      <Card accent="mint" className="grid gap-4" data-testid="confirm-payment">
        <p className="m-0 text-3xl font-semibold tabular-nums">{format.number(payout.amountCents / 100, { style: "currency", currency: "EUR" })}</p>
        <p className="m-0">{t("from", { fundraiser: receipt.fundraiser, reference: receipt.reference })}</p>
        {payout.state === "confirmed" ? <ReceiptResult state={{ status: "already_confirmed", receipt }} /> : <ConfirmButton token={token} />}
      </Card>
      <Card className="grid gap-3" data-testid="recipient-upload">
        <h2 className="text-lg">{t("uploadTitle")}</h2>
        <p className="m-0 text-sm">{t("uploadLead")}</p>
        {shownNotice ? (
          <p role="status" className="oc-alert m-0" data-tone={shownNotice === "uploaded" ? "success" : undefined} data-testid="upload-notice">
            {t(`uploadNotices.${shownNotice}`)}
          </p>
        ) : null}
        <form action={uploadReceiptDocumentAction.bind(null, token)} className="grid gap-3">
          <label className="grid gap-1 text-sm font-semibold" htmlFor="r-document">
            {t("uploadFile")}
            <input id="r-document" name="document" type="file" accept="application/pdf,image/jpeg,image/png" required className="font-normal" />
          </label>
          <span className="oc-muted text-sm">{t("uploadHint")}</span>
          <Input id="r-uploader" name="uploader" maxLength={80} label={t("uploaderLabel")} hint={t("uploaderHint")} />
          {sensitive ? (
            <p className="oc-muted m-0 text-sm" data-testid="upload-not-shareable">
              {t("notShareable")}
            </p>
          ) : (
            <label className="flex items-start gap-2 text-sm" htmlFor="r-shareable">
              <input id="r-shareable" name="shareable" type="checkbox" className="mt-1" />
              <span>{t("shareableLabel")}</span>
            </label>
          )}
          <div>
            <Button type="submit">{t("upload")}</Button>
          </div>
        </form>
        {mine.length ? (
          <ul className="m-0 grid gap-1 pl-5 text-sm" data-testid="recipient-documents">
            {mine.map((d) => (
              <li key={d.id}>
                {d.name} · {when(d.uploadedAt)} · SHA-256 <code>{d.sha256.slice(0, 12)}…</code> · {d.shareable ? t("shared") : t("notShared")}
              </li>
            ))}
          </ul>
        ) : null}
      </Card>
      <p className="oc-muted m-0 text-sm">{t("noApp")}</p>
    </RecipientFrame>
  );
}

/** US-13: for recipients without a smartphone browser: enter the code from the SMS. */
export async function ConfirmCodeScreen({ locale }: { locale: string }) {
  const t = await getTranslations({ locale, namespace: "Confirm" });
  return (
    <RecipientFrame title={t("title")} lead={t("leadCode")}>
      <Card accent="mint" className="grid gap-4">
        <CodeForm />
      </Card>
      <p className="oc-muted m-0 text-sm">{t("noApp")}</p>
    </RecipientFrame>
  );
}
