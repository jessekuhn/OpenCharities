import { getDataSource } from "@/lib/config";
import { getOcApi } from "@/lib/oc-api";
import { createApiRecipientProvider } from "./api-provider";
import { createFixtureRecipientProvider } from "./fixture-provider";
import type { RecipientProvider } from "./provider";

/** Picks the recipient source from OC_DATA_SOURCE (fixture by default). */
export function getRecipientProvider(): RecipientProvider {
  return getDataSource() === "api" ? createApiRecipientProvider(getOcApi()) : createFixtureRecipientProvider();
}
