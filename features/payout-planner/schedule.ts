import type { PlannerRules } from "./rules";

/** Why a payout does not go out today: the first rule that moved it. */
export type DeferralReason = "cut_off" | "weekend" | "cap";

export interface ScheduleItem {
  amountCents: number;
}

export interface ScheduledSlot {
  /** Local calendar date, YYYY-MM-DD. */
  scheduledDate: string;
  /** null when the payout goes out today. */
  deferredBy: DeferralReason | null;
}

/** Local date (YYYY-MM-DD) and minutes since midnight of `now` in the rules' time zone. */
export function localNow(now: Date, timeZone: string): { date: string; minutes: number } {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).formatToParts(now);
  const part = (type: Intl.DateTimeFormatPartTypes) => parts.find((p) => p.type === type)?.value ?? "00";
  return {
    date: `${part("year")}-${part("month")}-${part("day")}`,
    minutes: Number(part("hour")) * 60 + Number(part("minute")),
  };
}

export function addDays(date: string, days: number): string {
  const d = new Date(`${date}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

export function isWeekend(date: string): boolean {
  const day = new Date(`${date}T00:00:00Z`).getUTCDay();
  return day === 0 || day === 6;
}

function toMinutes(hhmm: string): number {
  const [h, m] = hhmm.split(":").map(Number);
  return (h ?? 0) * 60 + (m ?? 0);
}

/**
 * Assigns each item the earliest local date on which it may go out under the
 * cut-off, weekend and daily-cap rules, in input order. Items larger than the
 * daily cap can never be scheduled; callers must refuse them first.
 * Returns null for an item that does not fit within the horizon.
 */
export function schedule(items: ScheduleItem[], now: Date, rules: PlannerRules): (ScheduledSlot | null)[] {
  const { date: today, minutes } = localNow(now, rules.timeZone);
  const afterCutOff = minutes >= toMinutes(rules.cutOffTime);
  const firstDay = afterCutOff ? addDays(today, 1) : today;
  const firstReason: DeferralReason | null = afterCutOff ? "cut_off" : null;
  const totals = new Map<string, number>();

  return items.map((item) => {
    let day = firstDay;
    let reason: DeferralReason | null = firstReason;
    for (let i = 0; i <= rules.horizonDays; i++) {
      if (isWeekend(day)) {
        reason ??= "weekend";
      } else if ((totals.get(day) ?? 0) + item.amountCents > rules.dailyCapCents) {
        reason ??= "cap";
      } else {
        totals.set(day, (totals.get(day) ?? 0) + item.amountCents);
        return { scheduledDate: day, deferredBy: reason };
      }
      day = addDays(day, 1);
    }
    return null;
  });
}
