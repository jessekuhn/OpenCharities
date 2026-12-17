/**
 * US-05: restriction lists and the check that stops a payout. Pure, so planning,
 * paying out, the screens and the tests all use the same rules.
 *
 * Three lists apply: a legal list and an OC policy list (both fixed, simulated
 * example data, not legal advice) and the fundraiser's own list, edited by
 * administrators. An unverified recipient is stopped as well.
 */
export type ListId = "legal" | "oc_policy" | "own";
export const LIST_IDS: readonly ListId[] = ["legal", "oc_policy", "own"];

/** What an entry stops: a whole country, one region of a country, or a recipient name. */
export type EntryKind = "country" | "region" | "name";
export const ENTRY_KINDS: readonly EntryKind[] = ["country", "region", "name"];

export interface RestrictionEntry {
  id: string;
  list: ListId;
  kind: EntryKind;
  /** ISO 3166 two-letter code; required for country and region entries, optional for names. */
  country?: string;
  /** Region name within the country, e.g. "Crimea" (region entries). */
  region?: string;
  /** Recipient name (name entries). */
  name?: string;
  /** Plain-language reason shown to staff when a payout is stopped. */
  reason: string;
  /** Own list only: staff account id and time. */
  addedBy?: string;
  addedAt?: string;
}

/** Why one payout is stopped. Stored with the payout, so the run reads the same later. */
export interface Block {
  /** Which list stopped it, or "verification" for an unverified recipient. */
  source: ListId | "verification";
  /** What matched, e.g. "Region Crimea, Ukraine"; empty for verification. */
  match: string;
  reason: string;
}

/** Simulated example data for the prototype (US-18): not a real sanctions screening. */
export const FIXED_ENTRIES: readonly RestrictionEntry[] = [
  { id: "legal-kp", list: "legal", kind: "country", country: "KP", reason: "Simulated example: EU financial sanctions apply to North Korea." },
  { id: "legal-ua-crimea", list: "legal", kind: "region", country: "UA", region: "Crimea", reason: "Simulated example: EU restrictions apply to the Crimea region." },
  { id: "legal-name-1", list: "legal", kind: "name", name: "Test Sanctioned Person", reason: "Simulated example: this name is on the EU sanctions list." },
  { id: "oc-aq", list: "oc_policy", kind: "country", country: "AQ", reason: "Simulated example: OpenCharities has no verified partner organizations in Antarctica." },
  { id: "oc-name-1", list: "oc_policy", kind: "name", name: "Test Excluded Partner", reason: "Simulated example: excluded by OpenCharities after a failed partner review." },
];

/** Compares names and regions without case, accents, punctuation or extra spaces. */
export function normalize(text: string): string {
  return text
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim();
}

export interface CheckedRecipient {
  name: string;
  country: string;
  region?: string;
  /** US-05: set when a staff member marked the recipient as verified. */
  verifiedAt?: string;
}

function matches(entry: RestrictionEntry, r: CheckedRecipient): boolean {
  const sameCountry = entry.country === r.country;
  switch (entry.kind) {
    case "country":
      return sameCountry;
    case "region":
      return sameCountry && Boolean(r.region) && normalize(entry.region ?? "") === normalize(r.region ?? "");
    case "name":
      return (!entry.country || sameCountry) && normalize(entry.name ?? "") === normalize(r.name);
  }
}

/** Short description of what matched, for the payout and the screens. */
export function describeEntry(entry: Pick<RestrictionEntry, "kind" | "country" | "region" | "name">, countryName: (code: string) => string): string {
  if (entry.kind === "country") return `Country ${countryName(entry.country ?? "")}`;
  if (entry.kind === "region") return `Region ${entry.region}, ${countryName(entry.country ?? "")}`;
  return entry.country ? `Name ${entry.name}, ${countryName(entry.country)}` : `Name ${entry.name}`;
}

/** Every reason this recipient must not be paid; empty when the payout may go ahead. */
export function findBlocks(r: CheckedRecipient, entries: readonly RestrictionEntry[], countryName: (code: string) => string): Block[] {
  const blocks: Block[] = [];
  if (!r.verifiedAt) blocks.push({ source: "verification", match: "", reason: "The recipient has not been verified yet." });
  for (const entry of entries) {
    if (matches(entry, r)) blocks.push({ source: entry.list, match: describeEntry(entry, countryName), reason: entry.reason });
  }
  return blocks;
}

export type EntryProblem = "kind_invalid" | "country_missing" | "country_unknown" | "region_missing" | "name_missing" | "reason_missing";

export interface RawEntry {
  kind?: string;
  country?: string;
  region?: string;
  name?: string;
  reason?: string;
}

/** Checks an own-list entry typed by an administrator. */
export function validateEntry(
  raw: RawEntry,
  isKnownCountry: (code: string) => boolean,
): { ok: true; entry: Pick<RestrictionEntry, "kind" | "country" | "region" | "name" | "reason"> } | { ok: false; problems: EntryProblem[] } {
  const kind = (raw.kind ?? "").trim() as EntryKind;
  const country = (raw.country ?? "").trim().toUpperCase();
  const region = (raw.region ?? "").trim().replace(/\s+/g, " ");
  const name = (raw.name ?? "").trim().replace(/\s+/g, " ");
  const reason = (raw.reason ?? "").trim();
  const problems: EntryProblem[] = [];
  if (!ENTRY_KINDS.includes(kind)) problems.push("kind_invalid");
  if (kind !== "name" || country) {
    if (!country && kind !== "name") problems.push("country_missing");
    else if (country && !isKnownCountry(country)) problems.push("country_unknown");
  }
  if (kind === "region" && !region) problems.push("region_missing");
  if (kind === "name" && !name) problems.push("name_missing");
  if (!reason) problems.push("reason_missing");
  if (problems.length > 0) return { ok: false, problems };
  return {
    ok: true,
    entry: {
      kind,
      reason,
      ...(country ? { country } : {}),
      ...(kind === "region" ? { region } : {}),
      ...(kind === "name" ? { name } : {}),
    },
  };
}
