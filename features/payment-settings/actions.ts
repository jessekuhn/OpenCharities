"use server";

import { revalidatePath } from "next/cache";
import { getLocale } from "next-intl/server";
import { requireStaff } from "@/features/auth";
import { checkPaymentConfig, refusesLive } from "./check";
import { getPaymentConfigRepository } from "./get-repository";
import type { SaveConfigState } from "./state";

function field(formData: FormData, name: string): string {
  const value = formData.get(name);
  return typeof value === "string" ? value : "";
}

/**
 * US-18: saves a payment configuration only if it is test mode through and through.
 * A refused configuration changes nothing. The key is never stored, logged or echoed.
 * US-01: only signed-in staff, and only for their own fundraiser. Roles follow with US-33.
 */
export async function savePaymentConfigAction(_previous: SaveConfigState, formData: FormData): Promise<SaveConfigState> {
  const staff = await requireStaff(await getLocale(), "/settings/payments", "manage_payment_settings");
  const result = checkPaymentConfig({
    key: field(formData, "key"),
    mode: field(formData, "mode"),
    network: field(formData, "network"),
  });
  if (!result.ok) return { status: "refused", refusals: result.refusals, live: refusesLive(result.refusals) };

  const stored = await getPaymentConfigRepository(staff.fundraiserId).save(result.config, new Date());
  revalidatePath("/[locale]/(cockpit)/settings/payments", "page");
  return { status: "saved", network: stored.network, keyHint: stored.keyHint };
}
