/**
 * US-03: what a recipient is and the rules a recipient must meet. Pure, so the
 * same checks run for the form, the CSV import and the tests.
 */
export type PayoutMethod = "bank" | "wallet";
export const PAYOUT_METHODS: readonly PayoutMethod[] = ["bank", "wallet"];

export interface RecipientInput {
  name: string;
  /** ISO 3166 two-letter country code, e.g. AT. */
  country: string;
  /** US-05: optional region within the country, e.g. "Crimea", checked against restriction lists. */
  region?: string;
  method: PayoutMethod;
  /** US-14: donors and public proof see only the recipient ID and country, never name or region. */
  sensitive?: boolean;
  /** Set when method is "bank". Stored without spaces, upper case. */
  iban?: string;
  /** Set when method is "wallet". */
  walletAddress?: string;
  /** US-26: optional mobile-money number besides the main method, E.164 without spaces (e.g. +256772123456). */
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
  | "iban_missing"
  | "iban_invalid"
  | "wallet_missing"
  | "wallet_invalid"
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
  const method = (raw.method ?? "").trim().toLowerCase();
  const iban = (raw.iban ?? "").replace(/\s+/g, "").toUpperCase();
  const walletAddress = (raw.walletAddress ?? "").trim();
  const mobileMoney = (raw.mobileMoney ?? "").replace(/[\s()-]/g, "");

  if (!name) problems.push("name_missing");
  if (!country) problems.push("country_missing");
  else if (!isKnownCountry(country)) problems.push("country_unknown");
  if (method === "bank") {
    if (!iban) problems.push("iban_missing");
    else if (!isValidIban(iban)) problems.push("iban_invalid");
  } else if (method === "wallet") {
    if (!walletAddress) problems.push("wallet_missing");
    else if (!isValidWalletAddress(walletAddress)) problems.push("wallet_invalid");
  } else {
    problems.push("method_invalid");
  }
  if (mobileMoney && !isValidMobileNumber(mobileMoney)) problems.push("mobile_invalid");

  if (problems.length > 0) return { ok: false, problems };
  const sensitive = ["on", "yes", "true", "1", "y"].includes((raw.sensitive ?? "").trim().toLowerCase());
  const place = { name, country, ...(region ? { region } : {}), ...(sensitive ? { sensitive } : {}), ...(mobileMoney ? { mobileMoney } : {}) };
  return {
    ok: true,
    recipient: method === "bank" ? { ...place, method: "bank", iban } : { ...place, method: "wallet", walletAddress },
  };
}

/** Bank or wallet details shortened for lists and the change log: "AT61 …5678", "0x52…8f3a". */
export function maskAccount(recipient: Pick<RecipientInput, "method" | "iban" | "walletAddress">): string {
  if (recipient.method === "bank" && recipient.iban) return `${recipient.iban.slice(0, 4)} …${recipient.iban.slice(-4)}`;
  if (recipient.method === "wallet" && recipient.walletAddress) {
    return `${recipient.walletAddress.slice(0, 4)}…${recipient.walletAddress.slice(-4)}`;
  }
  return "–";
}

/** US-26: every payout detail (main account and mobile money), for change detection and the change log. */
export function payoutDetailsKey(recipient: Pick<RecipientInput, "method" | "iban" | "walletAddress" | "mobileMoney">): string {
  return `${accountKey(recipient)}${recipient.mobileMoney ? `|mobile:${recipient.mobileMoney}` : ""}`;
}

export function maskPayoutDetails(recipient: Pick<RecipientInput, "method" | "iban" | "walletAddress" | "mobileMoney">): string {
  return recipient.mobileMoney ? `${maskAccount(recipient)} · ${maskMobile(recipient.mobileMoney)}` : maskAccount(recipient);
}

export function maskMobile(number: string): string {
  return `${number.slice(0, 4)} …${number.slice(-4)}`;
}

/** The account the payout goes to, as one comparable string (method plus IBAN or wallet). */
export function accountKey(recipient: Pick<RecipientInput, "method" | "iban" | "walletAddress">): string {
  return `${recipient.method}:${recipient.method === "bank" ? recipient.iban : recipient.walletAddress}`;
}
