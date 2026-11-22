import { getNgoProvider } from "@/features/ngo-directory";
import { getRecipientProvider } from "@/features/payout-planner";
import type { Ngo, Recipient } from "@/lib/oc-api";

/** NGOs and recipients the planner works with, from fixtures or the sandbox API. */
export async function loadDirectory(): Promise<{ ngos: Ngo[]; recipients: Recipient[] }> {
  const [ngos, recipients] = await Promise.all([
    getNgoProvider()
      .list({ limit: 100 })
      .then((page) => page.items),
    getRecipientProvider().listAll(),
  ]);
  return { ngos, recipients };
}
