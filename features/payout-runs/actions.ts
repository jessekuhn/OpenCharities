"use server";

import { getCurrentUser } from "@/features/access";
import { createSimulatedPayoutAdapter } from "@/features/payout-adapter";
import { parseRecipientIds } from "@/features/payout-planner";
import { redirect } from "@/i18n/routing";
import { getRunStore } from "./get-store";
import { loadDirectory } from "./load";
import { confirmPayout, createRun, executeRun, NotAllowedError } from "./service";

function text(formData: FormData, name: string): string {
  const value = formData.get(name);
  return typeof value === "string" ? value : "";
}

function toLogin(locale: string, next: string): never {
  return redirect({ href: { pathname: "/login", query: { next } }, locale });
}

/** Every action checks the session itself: server actions are reachable by direct POST. */
export async function createRunAction(formData: FormData): Promise<void> {
  const locale = text(formData, "locale") || "en";
  const ngo = text(formData, "ngo");
  const recipients = text(formData, "recipients");
  const amount = text(formData, "amount");
  const user = await getCurrentUser();
  const { ngos, recipients: directory } = await loadDirectory();
  let result;
  try {
    result = await createRun(
      { ngoId: ngo, recipientIds: parseRecipientIds(recipients), amountPerRecipient: amount },
      user,
      { store: getRunStore(), ngos, recipients: directory, now: new Date() },
    );
  } catch (err) {
    if (err instanceof NotAllowedError) toLogin(locale, "/planner");
    throw err;
  }
  if (result.ok) redirect({ href: `/runs/${result.plan.id}`, locale });
  redirect({ href: { pathname: "/planner", query: { ngo, recipients, amount, refused: "1" } }, locale });
}

export async function executeRunAction(formData: FormData): Promise<void> {
  const locale = text(formData, "locale") || "en";
  const runId = text(formData, "runId");
  const scope = text(formData, "scope") === "all" ? "all" : "due";
  let summary;
  try {
    summary = await executeRun(runId, scope, await getCurrentUser(), {
      store: getRunStore(),
      adapter: createSimulatedPayoutAdapter(),
      now: new Date(),
    });
  } catch (err) {
    if (err instanceof NotAllowedError) toLogin(locale, `/runs/${runId}`);
    throw err;
  }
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
  let result;
  try {
    result = await confirmPayout(reference, text(formData, "received") === "yes", await getCurrentUser(), {
      store: getRunStore(),
      now: new Date(),
    });
  } catch (err) {
    if (err instanceof NotAllowedError) toLogin(locale, "/my-payouts");
    throw err;
  }
  const outcome = result.ok ? result.state : result.reason;
  redirect({ href: { pathname: "/my-payouts", query: { reference, outcome } }, locale });
}
