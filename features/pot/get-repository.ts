import { getStore } from "@/lib/store";
import { createStorePotRepository, type PotRepository } from "./repository";

/** The pot repository the app uses (server-side only). Swap the store here, nowhere else. */
export function getPotRepository(fundraiserId: string): PotRepository {
  return createStorePotRepository(getStore(), fundraiserId);
}
