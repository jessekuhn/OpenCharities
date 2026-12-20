import { readFileSync } from "node:fs";
import path from "node:path";
import { getDataDir } from "@/lib/config";

/**
 * US-21: fundraisers that registered themselves. Written by the registration
 * (`features/registration`) to the store document "registrations"; read here
 * synchronously, so `fundraiserName` stays a plain function for every screen.
 */
export type RegistrationKind = "organization" | "individual";

export interface RegisteredFundraiser {
  id: string;
  name: string;
  kind: RegistrationKind;
  createdAt: string;
}

export interface RegistrationsDocument {
  fundraisers: Record<string, RegisteredFundraiser>;
}

export const REGISTRATIONS_DOCUMENT = "registrations";

export function registeredFundraisers(): RegisteredFundraiser[] {
  try {
    const doc = JSON.parse(readFileSync(path.join(getDataDir(), `${REGISTRATIONS_DOCUMENT}.json`), "utf8")) as RegistrationsDocument;
    return Object.values(doc.fundraisers ?? {});
  } catch {
    return [];
  }
}
