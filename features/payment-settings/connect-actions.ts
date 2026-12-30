"use server";

import { revalidatePath } from "next/cache";
import { getLocale } from "next-intl/server";
import { requireStaff } from "@/features/auth";
import { accountBalances, checkTransfer } from "@/features/pot/accounts";
import { getPotRepository } from "@/features/pot/get-repository";
import { parseEuroAmount } from "@/features/pot/ledger";
import { isAccountActive } from "@/features/review/get-repository";
import { redirect } from "@/i18n/routing";
import { getRefusedLiveKeyNames } from "@/lib/config";
import { loadAccounts } from "./accounts";
import { getProviderConnectionRepository } from "./get-repository";
import { connectedProviders, enabledProvider, firstAccountId } from "./providers";

const PATH = "/settings/payments";

/** Only a run's route builder may be returned to after connecting; anything else goes to the settings. */
const RETURN_TO = /^\/runs\/[a-z0-9-]+\/routes$/;

async function back(notice: string, name = "") {
  revalidatePath("/[locale]/(cockpit)", "layout");
  return redirect({ href: { pathname: PATH, query: { notice, ...(name ? { name } : {}) } }, locale: await getLocale() });
}

/** US-22: finishes the (simulated) provider onboarding; only enabled providers, only approved accounts. */
export async function finishConnectAction(providerId: string, returnTo = ""): Promise<void> {
  const locale = await getLocale();
  const staff = await requireStaff(locale, PATH, "manage_payment_settings");
  if (!enabledProvider(providerId)) return back("provider_not_enabled");
  if (!(await isAccountActive(staff.fundraiserId))) return back("account_inactive");
  await getProviderConnectionRepository(staff.fundraiserId).connect(providerId, staff.name, new Date());
  if (RETURN_TO.test(returnTo)) {
    revalidatePath("/[locale]/(cockpit)", "layout");
    return redirect({ href: { pathname: returnTo, query: { notice: "connected" } }, locale });
  }
  return back("connected", providerId);
}

/**
 * US-22: disconnects a provider. A money account that still holds money must be emptied first while
 * another account could take the money; the last one can always be disconnected, and new runs,
 * pay-outs and donations are then refused until one is connected again.
 */
export async function disconnectAction(providerId: string): Promise<void> {
  const locale = await getLocale();
  const staff = await requireStaff(locale, PATH, "manage_payment_settings");
  const { balances, order } = await loadAccounts(staff.fundraiserId);
  if (order.includes(providerId) && order.length > 1 && (balances.get(providerId) ?? 0) > 0) return back("still_holds_money", providerId);
  const done = await getProviderConnectionRepository(staff.fundraiserId).disconnect(providerId, staff.name, new Date());
  return back(done ? "disconnected" : "not_connected", providerId);
}

/** Chooses the money account where donations land. */
export async function setMainAccountAction(providerId: string): Promise<void> {
  const staff = await requireStaff(await getLocale(), PATH, "manage_payment_settings");
  const done = await getProviderConnectionRepository(staff.fundraiserId).setMain(providerId);
  return back(done ? "main_changed" : "not_connected", providerId);
}

/** Moves money between two connected accounts (simulated); the pot stays the same. */
export async function transferAction(formData: FormData): Promise<void> {
  const staff = await requireStaff(await getLocale(), PATH, "manage_payment_settings");
  if (getRefusedLiveKeyNames().length > 0) return back("not_test_mode");
  if (!(await isAccountActive(staff.fundraiserId))) return back("account_inactive");
  const text = (name: string) => (typeof formData.get(name) === "string" ? (formData.get(name) as string) : "");
  const [from, to] = [text("from"), text("to")];
  const amount = parseEuroAmount(text("amount"));
  if (!amount.ok) return back(amount.problem);
  const connections = await getProviderConnectionRepository(staff.fundraiserId).get();
  const connected = connectedProviders(connections, "account").map((p) => p.id);
  const moved = await getPotRepository(staff.fundraiserId).addTransfer({ fromAccountId: from, toAccountId: to, cents: amount.cents }, staff.accountId, new Date(), (movements) =>
    checkTransfer(from, to, amount.cents, accountBalances(movements, firstAccountId(connections)), connected),
  );
  return moved.ok ? back("transferred") : back(moved.problem);
}
