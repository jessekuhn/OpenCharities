"use server";

import { getTranslations } from "next-intl/server";
import { getCurrentUser } from "@/features/access";
import { createSimulatedPayoutAdapter } from "@/features/payout-adapter";
import { parseRecipientIds } from "@/features/payout-planner";
import { redirect } from "@/i18n/routing";
import { setFlash } from "@/lib/flash";
import { money } from "./format";
import { getRunStore } from "./get-store";
import { loadDirectory } from "./load";
import { confirmPayout, createRun, executeRun, NotAllowedError } from "./service";

function text(formData: FormData, name: string): string {
  const value = formData.get(name);
  return typeof value === "string" ? value : "";
}

async function toLogin(locale: string, next: string): Promise<never> {
  const t = await getTranslations({ locale, namespace: "Toasts" });
  await setFlash({ tone: "error", message: t("signInFirst") });
  return redirect({ href: { pathname: "/login", query: { next } }, locale });
}

/** Every action checks the session itself: server actions are reachable by direct POST. */
export async function createRunAction(formData: FormData): Promise<void> {
  const locale = text(formData, "locale") || "en";
  const ngo = text(formData, "ngo");
  const recipients = text(formData, "recipients");
  const amount = text(formData, "amount");
  const confirmed = formData.get("confirmLarge") === "on";
  const t = await getTranslations({ locale, namespace: "Toasts" });
  const user = await getCurrentUser();
  const { ngos, recipients: directory } = await loadDirectory();
  let result;
  try {
    result = await createRun(
      { ngoId: ngo, recipientIds: parseRecipientIds(recipients), amountPerRecipient: amount, confirmedLargeRun: confirmed },
      user,
      { store: getRunStore(), ngos, recipients: directory, now: new Date() },
    );
  } catch (err) {
    if (err instanceof NotAllowedError) await toLogin(locale, "/planner");
    throw err;
  }
  if (result.ok) {
    const { plan } = result;
    await setFlash({
      tone: "success",
      message: t("runCreated", {
        id: plan.id,
        count: plan.groups.reduce((n, g) => n + g.payouts.length, 0),
        total: money(plan.totalCents, locale),
        ngo: plan.ngoId,
      }),
    });
    redirect({ href: `/runs/${plan.id}`, locale });
    return;
  }
  await setFlash({
    tone: result.error.code === "confirmation_required" ? "info" : "error",
    message: result.error.code === "confirmation_required" ? t("runNeedsConfirmation") : t("runRefused"),
  });
  redirect({
    href: { pathname: "/planner", query: { ngo, recipients, amount, refused: "1", ...(confirmed ? { confirmed: "1" } : {}) } },
    locale,
  });
}

export async function executeRunAction(formData: FormData): Promise<void> {
  const locale = text(formData, "locale") || "en";
  const runId = text(formData, "runId");
  const scope = text(formData, "scope") === "all" ? "all" : "due";
  const t = await getTranslations({ locale, namespace: "Toasts" });
  let summary;
  try {
    summary = await executeRun(runId, scope, await getCurrentUser(), {
      store: getRunStore(),
      adapter: createSimulatedPayoutAdapter(),
      now: new Date(),
    });
  } catch (err) {
    if (err instanceof NotAllowedError) await toLogin(locale, `/runs/${runId}`);
    throw err;
  }
  await setFlash(
    summary.failed > 0
      ? { tone: "error", message: t("runExecutedWithFailures", { sent: summary.sent, failed: summary.failed }) }
      : summary.sent > 0
        ? { tone: "success", message: t("runExecuted", { sent: summary.sent }) }
        : { tone: "info", message: t("runNothingDue") },
  );
  redirect({
    href: {
      pathname: `/runs/${runId}`,
      query: { sent: String(summary.sent), failed: String(summary.failed), waiting: String(summary.waiting) },
    },
    locale,
  });
}

export async function confirmPayoutAction(formData: FormData): Promise<void> {
  const locale = text(formData, "locale") || "en";
  const reference = text(formData, "reference");
  const t = await getTranslations({ locale, namespace: "Toasts" });
  let result;
  try {
    result = await confirmPayout(reference, text(formData, "received") === "yes", await getCurrentUser(), {
      store: getRunStore(),
      now: new Date(),
    });
  } catch (err) {
    if (err instanceof NotAllowedError) await toLogin(locale, "/my-payouts");
    throw err;
  }
  await setFlash(
    !result.ok
      ? { tone: "error", message: t("confirmFailed") }
      : result.state === "confirmed"
        ? { tone: "success", message: t("payoutConfirmed") }
        : { tone: "info", message: t("payoutDisputed") },
  );
  const outcome = result.ok ? result.state : result.reason;
  redirect({ href: { pathname: "/my-payouts", query: { reference, outcome } }, locale });
}
