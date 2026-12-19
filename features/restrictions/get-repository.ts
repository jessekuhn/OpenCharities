import { countryName } from "@/features/recipients/recipient";
import { getStore } from "@/lib/store";
import { findBlocks, type Block, type CheckedRecipient } from "./lists";
import { createStoreRestrictionRepository, type RestrictionRepository } from "./repository";

/** The restriction repository the app uses (server-side only). */
export function getRestrictionRepository(fundraiserId: string): RestrictionRepository {
  return createStoreRestrictionRepository(getStore(), fundraiserId);
}

/** US-05: a checker over every list that applies to this fundraiser right now. */
export async function getRestrictionCheck(fundraiserId: string): Promise<(recipient: CheckedRecipient) => Block[]> {
  const entries = await getRestrictionRepository(fundraiserId).all();
  return (recipient) => findBlocks(recipient, entries, countryName);
}
