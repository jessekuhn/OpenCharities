import { countryName } from "@/features/recipients/recipient";
import { getStore } from "@/lib/store";
import { createStoreExceptionRepository, type ExceptionRepository } from "./exceptions-repository";
import { checkRecipient, findBlocks, type Block, type CheckedRecipient } from "./lists";
import { createStoreRestrictionRepository, type RestrictionRepository } from "./repository";

/** The restriction repository the app uses (server-side only). */
export function getRestrictionRepository(fundraiserId: string): RestrictionRepository {
  return createStoreRestrictionRepository(getStore(), fundraiserId);
}

/** US-30: OC policy exceptions (server-side only). */
export function getExceptionRepository(): ExceptionRepository {
  return createStoreExceptionRepository(getStore());
}

async function load(fundraiserId: string) {
  const now = new Date();
  const [entries, opened] = await Promise.all([getRestrictionRepository(fundraiserId).all(), getExceptionRepository().activeFor(fundraiserId, now)]);
  return { entries, opened };
}

/** US-05: a checker over every list that applies to this fundraiser right now (US-30 exceptions included). */
export async function getRestrictionCheck(fundraiserId: string): Promise<(recipient: CheckedRecipient) => Block[]> {
  const { entries, opened } = await load(fundraiserId);
  return (recipient) => findBlocks(recipient, entries, countryName, opened);
}

/** US-30: the exception IDs that let this recipient pass right now, to mark the payout. */
export async function getExceptionMarks(fundraiserId: string): Promise<(recipient: CheckedRecipient) => string[]> {
  const { entries, opened } = await load(fundraiserId);
  return (recipient) => checkRecipient(recipient, entries, countryName, opened).exceptionIds;
}
