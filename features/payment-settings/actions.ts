"use server";

import { revalidatePath } from "next/cache";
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
 * Access control follows with sign-in (US-01) and roles (US-33).
 */
export async function savePaymentConfigAction(_previous: SaveConfigState, formData: FormData): Promise<SaveConfigState> {
  const result = checkPaymentConfig({
    key: field(formData, "key"),
    mode: field(formData, "mode"),
    network: field(formData, "network"),
  });
  if (!result.ok) return { status: "refused", refusals: result.refusals, live: refusesLive(result.refusals) };

  const stored = await getPaymentConfigRepository().save(result.config, new Date());
  revalidatePath("/[locale]/(cockpit)/settings/payments", "page");
  return { status: "saved", network: stored.network, keyHint: stored.keyHint };
}
