import { ROUTE_IDS, type RouteCost, type RouteId, type RouteTable } from "./routes";

/** Total cost of sending `amountCents` over a route, in cents. */
export function costCents(route: RouteCost, amountCents: number): number {
  return route.fixedCents + Math.round((amountCents * route.bps) / 10_000);
}

export interface Comparison {
  amountCents: number;
  costs: Record<RouteId, number>;
  /** Every route that ties for the lowest cost. */
  cheapest: RouteId[];
}

export function compareAt(routes: RouteTable, amountCents: number): Comparison {
  const costs = Object.fromEntries(ROUTE_IDS.map((id) => [id, costCents(routes[id], amountCents)])) as Record<RouteId, number>;
  const min = Math.min(...Object.values(costs));
  return { amountCents, costs, cheapest: ROUTE_IDS.filter((id) => costs[id] === min) };
}

/**
 * How the stablecoin route compares with another route across all amounts.
 * Costs are straight lines (fixed + share of the amount), so they cross at
 * most once: below or above that amount one of the two is cheaper.
 */
export type Condition =
  | { route: RouteId; kind: "always_cheaper" }
  | { route: RouteId; kind: "never_cheaper" }
  | { route: RouteId; kind: "cheaper_above"; amountCents: number }
  | { route: RouteId; kind: "cheaper_below"; amountCents: number };

export function stablecoinConditions(routes: RouteTable): Condition[] {
  const s = routes.stablecoin;
  return ROUTE_IDS.filter((id) => id !== "stablecoin").map((id): Condition => {
    const r = routes[id];
    const fixedGap = r.fixedCents - s.fixedCents; // > 0: stablecoin cheaper at small amounts
    const rateGap = s.bps - r.bps; // > 0: stablecoin dearer per euro
    if (rateGap === 0) return { route: id, kind: fixedGap > 0 ? "always_cheaper" : "never_cheaper" };
    const crossing = Math.round((fixedGap * 10_000) / rateGap);
    if (crossing <= 0) return { route: id, kind: rateGap < 0 ? "always_cheaper" : "never_cheaper" };
    return rateGap > 0 ? { route: id, kind: "cheaper_below", amountCents: crossing } : { route: id, kind: "cheaper_above", amountCents: crossing };
  });
}

/** Reads one number from a query value, falling back when it is missing or not a sane non-negative number. */
export function readNumber(raw: string | undefined, fallback: number, max: number): number {
  if (raw === undefined || raw.trim() === "") return fallback;
  const value = Number(raw.replace(",", "."));
  return Number.isFinite(value) && value >= 0 && value <= max ? value : fallback;
}
