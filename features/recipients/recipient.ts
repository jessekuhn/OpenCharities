/**
 * US-03: what a recipient is and the rules a recipient must meet. Pure, so the
 * same checks run for the form, the CSV import and the tests.
 */
export type PayoutMethod = "bank" | "wallet" | "mobile";
export const PAYOUT_METHODS: readonly PayoutMethod[] = ["bank", "wallet", "mobile"];

export interface RecipientInput {
  name: string;
  /** ISO 3166 two-letter country code, e.g. AT. */
  country: string;
  /** US-05: optional region within the country, e.g. "Crimea", checked against restriction lists. */
  region?: string;
  /** How the recipient is paid by default. A recipient can have several details; each payout's route picks one. */
  method: PayoutMethod;
  /** US-14: donors and public proof see only the recipient ID and country, never name or region. */
  sensitive?: boolean;
  /** Stored without spaces, upper case. */
  iban?: string;
  /** Wallet on a test network, alone or besides the IBAN. */
  walletAddress?: string;
  /** US-26: mobile-money number, alone or besides the others, E.164 without spaces (e.g. +256772123456). */
  mobileMoney?: string;
}

export interface Recipient extends RecipientInput {
  id: string;
  /** Active recipients can be planned; archived ones only appear in reports (US-03). */
  status: "active" | "archived";
  /** US-05: set when a staff member checked who the recipient is; cleared when the bank or wallet details change. */
  verifiedAt?: string;
  /** US-05: staff account id of whoever verified. */
  verifiedBy?: string;
  createdAt: string;
  updatedAt: string;
}

/** Field problems, each with a plain-language message in messages/en.json (Recipients.problems). */
export type FieldProblem =
  | "name_missing"
  | "country_missing"
  | "country_unknown"
  | "method_invalid"
  | "details_missing"
  | "iban_missing"
  | "iban_invalid"
  | "wallet_missing"
  | "wallet_invalid"
  | "mobile_missing"
  | "mobile_invalid";

const REGIONS = new Intl.DisplayNames(["en"], { type: "region" });

/** English name of a country code, or the code itself if it is not a known country. */
export function countryName(code: string): string {
  return REGIONS.of(code) ?? code;
}

export function isKnownCountry(code: string): boolean {
  if (!/^[A-Z]{2}$/.test(code)) return false;
  const name = REGIONS.of(code);
  return Boolean(name) && name !== code && name !== "Unknown Region";
}

/** IBAN check: country code, two check digits, 11-30 letters or digits, and the ISO 7064 mod-97 checksum. */
export function isValidIban(iban: string): boolean {
  if (!/^[A-Z]{2}\d{2}[A-Z0-9]{11,30}$/.test(iban)) return false;
  const rearranged = iban.slice(4) + iban.slice(0, 4);
  const digits = rearranged.replace(/[A-Z]/g, (c) => String(c.charCodeAt(0) - 55));
  let remainder = 0;
  for (const d of digits) remainder = (remainder * 10 + Number(d)) % 97;
  return remainder === 1;
}

/** An EVM wallet address (0x plus 40 hex characters); used on test networks only (US-18). */
export function isValidWalletAddress(address: string): boolean {
  return /^0x[0-9a-fA-F]{40}$/.test(address);
}

export interface RawRecipient {
  name?: string;
  country?: string;
  region?: string;
  method?: string;
  /** US-14: "on", "yes", "true", "1" or "y" mark the recipient as sensitive. */
  sensitive?: string;
  iban?: string;
  walletAddress?: string;
  mobileMoney?: string;
}

/** US-26: a mobile-money number in international form, "+" and 8 to 15 digits. */
export function isValidMobileNumber(number: string): boolean {
  return /^\+[1-9]\d{7,14}$/.test(number);
}

/** Cleans and checks one recipient. Returns the recipient or every problem found (in a fixed order). */
export function validateRecipient(raw: RawRecipient): { ok: true; recipient: RecipientInput } | { ok: false; problems: FieldProblem[] } {
  const problems: FieldProblem[] = [];
  const name = (raw.name ?? "").trim().replace(/\s+/g, " ");
  const country = (raw.country ?? "").trim().toUpperCase();
  const region = (raw.region ?? "").trim().replace(/\s+/g, " ");
  const typedMethod = (raw.method ?? "").trim().toLowerCase();
  const iban = (raw.iban ?? "").replace(/\s+/g, "").toUpperCase();
  const walletAddress = (raw.walletAddress ?? "").trim();
  const mobileMoney = (raw.mobileMoney ?? "").replace(/[\s()-]/g, "");

  if (!name) problems.push("name_missing");
  if (!country) problems.push("country_missing");
  else if (!isKnownCountry(country)) problems.push("country_unknown");
  // Any combination of the three details is fine. Without a stated method the first one filled in is the default.
  const method = PAYOUT_METHODS.find((m) => m === typedMethod) ?? (typedMethod ? null : iban ? "bank" : walletAddress ? "wallet" : mobileMoney ? "mobile" : undefined);
  if (method === null) problems.push("method_invalid");
  else if (method === undefined) problems.push("details_missing");
  if (iban && !isValidIban(iban)) problems.push("iban_invalid");
  else if (!iban && method === "bank") problems.push("iban_missing");
  if (walletAddress && !isValidWalletAddress(walletAddress)) problems.push("wallet_invalid");
  else if (!walletAddress && method === "wallet") problems.push("wallet_missing");
  if (mobileMoney && !isValidMobileNumber(mobileMoney)) problems.push("mobile_invalid");
  else if (!mobileMoney && method === "mobile") problems.push("mobile_missing");

  if (problems.length > 0 || !method) return { ok: false, problems };
  const sensitive = ["on", "yes", "true", "1", "y"].includes((raw.sensitive ?? "").trim().toLowerCase());
  return {
    ok: true,
    recipient: {
      name,
      country,
      ...(region ? { region } : {}),
      ...(sensitive ? { sensitive } : {}),
      method,
      ...(iban ? { iban } : {}),
      ...(walletAddress ? { walletAddress } : {}),
      ...(mobileMoney ? { mobileMoney } : {}),
    },
  };
}

type Details = Pick<RecipientInput, "iban" | "walletAddress" | "mobileMoney">;

/** The payout methods a recipient has details for. */
export function payoutMethods(recipient: Details): PayoutMethod[] {
  return [...(recipient.iban ? (["bank"] as const) : []), ...(recipient.walletAddress ? (["wallet"] as const) : []), ...(recipient.mobileMoney ? (["mobile"] as const) : [])];
}

/** One detail shortened for lists and the change log: "AT61 …5678", "0x52…8f3a", "+256 …3456". */
function maskDetail(recipient: Details, method: PayoutMethod): string {
  if (method === "bank") return recipient.iban ? `${recipient.iban.slice(0, 4)} …${recipient.iban.slice(-4)}` : "–";
  if (method === "wallet") return recipient.walletAddress ? `${recipient.walletAddress.slice(0, 4)}…${recipient.walletAddress.slice(-4)}` : "–";
  return recipient.mobileMoney ? `${recipient.mobileMoney.slice(0, 4)} …${recipient.mobileMoney.slice(-4)}` : "–";
}

/** The default account, shortened. */
export function maskAccount(recipient: Pick<RecipientInput, "method"> & Details): string {
  return maskDetail(recipient, recipient.method);
}

/** US-26: every payout detail, shortened, for the lists and the change log. */
export function maskPayoutDetails(recipient: Details): string {
  return payoutMethods(recipient).map((m) => maskDetail(recipient, m)).join(" · ") || "–";
}

/** Every account the recipient can be paid to, each as one comparable string (method plus detail). */
export function accountKeys(recipient: Details): string[] {
  return payoutMethods(recipient).map((m) => `${m}:${m === "bank" ? recipient.iban : m === "wallet" ? recipient.walletAddress!.toLowerCase() : recipient.mobileMoney}`);
}

/** US-26: all payout details as one string, for change detection: a new or changed detail needs a new verification. */
export function payoutDetailsKey(recipient: Details): string {
  return accountKeys(recipient).join("|");
}
