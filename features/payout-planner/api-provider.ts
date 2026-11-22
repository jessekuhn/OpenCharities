import type { OcApiClient, Recipient } from "@/lib/oc-api";
import type { RecipientProvider } from "./provider";

const PAGE_SIZE = 100;
/** Safety stop so a misbehaving cursor can never loop forever. */
const MAX_PAGES = 20;

/** Reads the sandbox API through lib/oc-api. Server-side only (needs the group key). */
export function createApiRecipientProvider(api: OcApiClient): RecipientProvider {
  return {
    source: "api",
    async listAll() {
      const all: Recipient[] = [];
      let cursor: string | undefined;
      for (let page = 0; page < MAX_PAGES; page++) {
        const res = await api.recipients.list({ limit: PAGE_SIZE, cursor });
        all.push(...res.data);
        if (!res.meta.nextCursor) break;
        cursor = res.meta.nextCursor;
      }
      return all;
    },
  };
}
