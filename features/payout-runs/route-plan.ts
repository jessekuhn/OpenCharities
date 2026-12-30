import { connectedProviders, enabledProvider, isConnected, OFFRAMP_COUNTRIES, providersFor, type Connections, type Destination, type PaymentProvider } from "@/features/payment-settings/providers";
import type { RecipientInput } from "@/features/recipients/recipient";
import { COVERAGE } from "./coverage";
import type { PayoutRoute } from "./run";
import { SEPA_COUNTRIES } from "./settlement";

/**
 * The route of a payout as a line of connected steps, and the one check that decides whether it
 * works. The route builder, the run page, planning and the pay-out all use `checkPath`, so what the
 * screen shows in green is exactly what can be saved and paid. Pure; also runs in the browser.
 *
 *   account → bank or mobile money               the account's provider pays directly
 *   account → wallet → the recipient's wallet    stablecoins (route 2 of the proposal)
 *   account → wallet → off-ramp → bank, mobile money or cash   local currency (route 1)
 *
 * The first step is "account" (automatic: the main account first) or "account:<provider id>" when
 * staff chose the money account the payout leaves from.
 */
export type EndPoint = Destination | "wallet";
export type StepId = "account" | `account:${string}` | `wallet:${string}` | `offramp:${string}` | `to:${EndPoint}`;
export const PATH_SEPARATOR = ">";

export interface RoutePlan {
  route: PayoutRoute;
  /** The money account staff chose to pay from; without it the main account pays first, then any other that holds enough. */
  accountId?: string;
  /** Stablecoin routes: the organization's wallet provider. */
  walletId?: string;
  /** Off-ramp route: who pays out in local currency. */
  offrampId?: string;
  /** Off-ramp route: where the money arrives. */
  destination?: Destination;
}

/** What the check needs to know about a recipient; no account numbers, so it is safe to send to the browser. */
export interface RouteRecipient {
  country: string;
  bank: boolean;
  wallet: boolean;
  mobile: boolean;
}

export function routeRecipient(r: Pick<RecipientInput, "country" | "iban" | "walletAddress" | "mobileMoney">): RouteRecipient {
  return { country: r.country, bank: Boolean(r.iban), wallet: Boolean(r.walletAddress), mobile: Boolean(r.mobileMoney) };
}

/** Why a line of steps does not work; each has a message in RouteBuilder.reasons with {provider} and {country}. */
export type PathReason =
  | "start_at_account"
  | "no_account"
  | "not_connected"
  | "wallet_first"
  | "cash_needs_offramp"
  | "offramp_needed"
  | "offramp_pays_local"
  | "provider_not_in_country"
  | "provider_not_to_destination"
  | "mobile_not_in_country"
  | "no_iban"
  | "no_wallet"
  | "no_mobile"
  | "wrong_order";

export type PathCheck =
  | { status: "valid"; plan: RoutePlan }
  /** Fine so far; the next step is missing. */
  | { status: "incomplete" }
  | { status: "invalid"; reason: PathReason; providerId?: string };

export function parsePath(path: string): StepId[] {
  return path.split(PATH_SEPARATOR).filter(Boolean) as StepId[];
}

export function checkPath(steps: readonly StepId[], recipient: RouteRecipient, connections: Connections): PathCheck {
  const no = (reason: PathReason, providerId?: string): PathCheck => ({ status: "invalid", reason, ...(providerId ? { providerId } : {}) });
  if (steps.length === 0) return { status: "incomplete" };
  const [first, accountId] = steps[0].split(":");
  if (first !== "account") return no("start_at_account");
  if (!isConnected(connections)) return no("no_account");
  if (accountId && !connectedProviders(connections, "account").some((p) => p.id === accountId)) return no("not_connected", accountId);
  const yes = (plan: RoutePlan): PathCheck => ({ status: "valid", plan: { ...plan, ...(accountId ? { accountId } : {}) } });

  let wallet: PaymentProvider | undefined;
  let offramp: PaymentProvider | undefined;
  for (const [i, step] of steps.entries()) {
    if (i === 0) continue;
    const [kind, id] = step.split(":") as [string, string];
    if (kind === "wallet" || kind === "offramp") {
      const provider = enabledProvider(id);
      if (!provider?.roles.includes(kind)) return no("wrong_order");
      if (!connectedProviders(connections, kind).some((p) => p.id === id)) return no("not_connected", id);
      if (kind === "wallet") {
        if (wallet || offramp) return no("wrong_order");
        wallet = provider;
      } else {
        if (!wallet) return no("wallet_first");
        if (offramp) return no("wrong_order");
        if (!provider.countries?.includes(recipient.country)) return no("provider_not_in_country", id);
        offramp = provider;
      }
      continue;
    }
    if (kind !== "to" || i !== steps.length - 1) return no("wrong_order");
    const to = id as EndPoint;
    if (to === "wallet") {
      if (offramp) return no("offramp_pays_local");
      if (!wallet) return no("wallet_first");
      return recipient.wallet ? yes({ route: "wallet-testnet-simulated", walletId: wallet.id }) : no("no_wallet");
    }
    if (wallet && !offramp) return no("offramp_needed");
    if (offramp && !offramp.destinations?.includes(to)) return no("provider_not_to_destination", offramp.id);
    if (to === "cash" && !offramp) return no("cash_needs_offramp");
    if (to === "bank" && !recipient.bank) return no("no_iban");
    if (to === "mobile" && !recipient.mobile) return no("no_mobile");
    if (offramp) return yes({ route: "stablecoin-offramp-simulated", walletId: wallet!.id, offrampId: offramp.id, destination: to });
    const sepa = SEPA_COUNTRIES.has(recipient.country);
    if (to === "bank") return yes({ route: sepa ? "sepa-simulated" : "swift-simulated" });
    if (!sepa && !COVERAGE.mobile_money.includes(recipient.country)) return no("mobile_not_in_country");
    return yes({ route: "mobile-money-simulated" });
  }
  return { status: "incomplete" };
}

/** The steps of a stored plan. A stablecoin plan without providers (stored before they existed) stays incomplete. */
export function pathOf(plan: RoutePlan): StepId[] {
  const account: StepId = plan.accountId ? `account:${plan.accountId}` : "account";
  if (plan.route === "sepa-simulated" || plan.route === "swift-simulated") return [account, "to:bank"];
  if (plan.route === "mobile-money-simulated") return [account, "to:mobile"];
  const wallet: StepId[] = plan.walletId ? [`wallet:${plan.walletId}`] : [];
  if (plan.route === "wallet-testnet-simulated") return plan.walletId ? [account, ...wallet, "to:wallet"] : [account];
  return plan.walletId && plan.offrampId && plan.destination ? [account, ...wallet, `offramp:${plan.offrampId}`, `to:${plan.destination}`] : [account, ...wallet];
}

const COLUMN: Record<string, number> = { account: 0, wallet: 1, offramp: 2, to: 3 };
/** 0 to 3: account, wallet, off-ramp, recipient. */
export const column = (step: StepId) => COLUMN[step.split(":")[0]];

/**
 * The line after a click on a box: a box already in the line cuts it there (the last one is taken
 * off); another box of the same column takes that one's place, so a provider can be switched
 * without building the rest again; anything else is added after the steps that come before it.
 */
export function clickStep(path: readonly StepId[], step: StepId): StepId[] {
  const at = path.indexOf(step);
  if (at >= 0) return path.slice(0, at === path.length - 1 && at > 0 ? at : at + 1);
  if (path.some((s) => column(s) === column(step))) return path.map((s) => (column(s) === column(step) ? step : s));
  return [...path.filter((s) => column(s) < column(step)), step];
}

/** Names a route without its money account, which is chosen separately, so routes can be compared. */
export const pathKey = (plan: RoutePlan): string => pathOf({ ...plan, accountId: undefined }).join(PATH_SEPARATOR);

/** The same line, paid from another account; an empty id means automatic. */
export const withAccount = (path: readonly StepId[], accountId: string): StepId[] => [accountId ? `account:${accountId}` : "account", ...path.slice(1)];

/** Every route that works for this recipient with the connected providers; direct ones first. */
export function possiblePlans(recipient: RouteRecipient, connections: Connections): RoutePlan[] {
  const wallets = connectedProviders(connections, "wallet").map((p): StepId => `wallet:${p.id}`);
  const offramps = connectedProviders(connections, "offramp").map((p): StepId => `offramp:${p.id}`);
  const paths: StepId[][] = [
    ["account", "to:bank"],
    ["account", "to:mobile"],
    ...wallets.map((w): StepId[] => ["account", w, "to:wallet"]),
    ...wallets.flatMap((w) => offramps.flatMap((o) => (["bank", "mobile", "cash"] as const).map((d): StepId[] => ["account", w, o, `to:${d}`]))),
  ];
  return paths.flatMap((p) => {
    const check = checkPath(p, recipient, connections);
    return check.status === "valid" ? [check.plan] : [];
  });
}

/** Providers that are not connected yet but would open another route to this recipient. */
export function providersToConnect(recipient: RouteRecipient, connections: Connections): PaymentProvider[] {
  const missing = (role: "wallet" | "offramp") => providersFor(role).filter((p) => !connectedProviders(connections, role).some((c) => c.id === p.id));
  const served = OFFRAMP_COUNTRIES.includes(recipient.country);
  const wallets = recipient.wallet || served ? missing("wallet").filter((p) => !p.countries || recipient.wallet || p.countries.includes(recipient.country)) : [];
  const offramps = missing("offramp").filter(
    (p) => p.countries!.includes(recipient.country) && p.destinations!.some((d) => d === "cash" || recipient[d]),
  );
  return [...new Set([...wallets, ...offramps])];
}

/** The plan a new payout starts with: the recipient's default way to be paid, with the first providers that fit. */
export function defaultPlan(route: PayoutRoute, recipient: RouteRecipient, connections: Connections): RoutePlan {
  return completePlan({ route }, recipient, connections);
}

/** Fills in the providers of a stablecoin plan that has none; any other plan is returned as it is. */
export function completePlan(plan: RoutePlan, recipient: RouteRecipient, connections: Connections): RoutePlan {
  const bare = (plan.route === "wallet-testnet-simulated" && !plan.walletId) || (plan.route === "stablecoin-offramp-simulated" && !plan.offrampId);
  const found = bare ? possiblePlans(recipient, connections).find((p) => p.route === plan.route) : undefined;
  return found ? { ...found, ...(plan.accountId ? { accountId: plan.accountId } : {}) } : plan;
}

/** Whether a payout can be paid on its plan right now. A provider may have been disconnected since. */
export function checkPlan(plan: RoutePlan, recipient: RouteRecipient, connections: Connections): PathCheck {
  return checkPath(pathOf(plan), recipient, connections);
}

/** Why a kind of route is not offered at all; each has a message in Runs.routeReasons. */
export type RouteReason = "no_iban" | "no_wallet" | "no_mobile" | "no_bank_or_mobile" | "sepa_country" | "no_coverage" | "connect_provider";

export function missingRoutes(recipient: RouteRecipient, connections: Connections): { route: PayoutRoute; reason: RouteReason; providers: PaymentProvider[] }[] {
  const possible = new Set(possiblePlans(recipient, connections).map((p) => p.route));
  const sepa = SEPA_COUNTRIES.has(recipient.country);
  const connect = providersToConnect(recipient, connections);
  const reasons: [PayoutRoute, RouteReason][] = [
    [sepa ? "sepa-simulated" : "swift-simulated", "no_iban"],
    ["mobile-money-simulated", recipient.mobile ? "no_coverage" : "no_mobile"],
    ["wallet-testnet-simulated", recipient.wallet ? "connect_provider" : "no_wallet"],
    ["stablecoin-offramp-simulated", sepa ? "sepa_country" : !OFFRAMP_COUNTRIES.includes(recipient.country) ? "no_coverage" : connect.length > 0 ? "connect_provider" : "no_bank_or_mobile"],
  ];
  return reasons.filter(([route]) => !possible.has(route)).map(([route, reason]) => ({ route, reason, providers: reason === "connect_provider" ? connect.filter((p) => route === "stablecoin-offramp-simulated" || p.roles.includes("wallet")) : [] }));
}
