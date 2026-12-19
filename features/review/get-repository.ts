import { getStore } from "@/lib/store";
import { createStoreReviewRepository, type ReviewRepository } from "./repository";

/** The review repository the app uses (server-side only). */
export function getReviewRepository(): ReviewRepository {
  return createStoreReviewRepository(getStore());
}

/** US-19: inactive or closed accounts cannot fund a pot, create or pay out a run. */
export async function isAccountActive(fundraiserId: string): Promise<boolean> {
  return getReviewRepository().isActive(fundraiserId);
}
