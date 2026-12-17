import { connection } from "next/server";
import { getFormatter, getTranslations } from "next-intl/server";
import type { ReactNode } from "react";
import { Card, Wordmark } from "@/components/brand";
import { Link } from "@/i18n/routing";
import { CodeForm } from "./CodeForm";
import { ConfirmButton } from "./ConfirmButton";
import { findReceipt } from "./confirm";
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
export async function ConfirmLinkScreen({ locale, token }: { locale: string; token: string }) {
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
  return (
    <RecipientFrame title={t("title")} lead={payout.state === "confirmed" ? t("leadDone") : t("lead")}>
      <Card accent="mint" className="grid gap-4" data-testid="confirm-payment">
        <p className="m-0 text-3xl font-semibold tabular-nums">{format.number(payout.amountCents / 100, { style: "currency", currency: "EUR" })}</p>
        <p className="m-0">{t("from", { fundraiser: receipt.fundraiser, reference: receipt.reference })}</p>
        {payout.state === "confirmed" ? <ReceiptResult state={{ status: "already_confirmed", receipt }} /> : <ConfirmButton token={token} />}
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
