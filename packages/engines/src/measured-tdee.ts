import type { MeasuredTdee, WeighIn } from "@fit/shared";
import { dayAfter } from "./local-dates";

// The constants of ADR 0010
export const KCAL_PER_KG = 7700;
const WINDOW_WEIGH_INS = 8;
export const MEASURED_TDEE_WEIGH_INS = 4;
export const MEASURED_TDEE_DAYS = 21;
export const MEASURED_TDEE_LOGGED_PERCENT = 80;
const GUARD_PERCENT = 25;
export const WEEKLY_STEP_KCAL = 150;

// A day with at least one Food Entry, and the kcal logged on it. A day with only water logged isn't one
export type FoodDay = { date: string; kcal: number };

export type MeasuredTdeeInput = {
  // The user's Weigh-ins, in any order
  weighIns: readonly WeighIn[];
  // The days with a Food Entry; those outside the window are left out
  foodDays: readonly FoodDay[];
  // Mifflin-St Jeor × the Activity Level at the latest Weigh-in (`activityLevelEstimate`)
  estimateKcal: number;
};

const daysBetween = (from: string, to: string) =>
  Math.round((Date.parse(`${to}T12:00:00Z`) - Date.parse(`${from}T12:00:00Z`)) / 86_400_000);

// Up to the last 8 Weigh-ins, oldest first
const lastWeighIns = (weighIns: readonly WeighIn[]) =>
  [...weighIns].sort((a, b) => a.date.localeCompare(b.date)).slice(-WINDOW_WEIGH_INS);

// The kcal a day the user burns, by energy balance over up to their last 8 Weigh-ins (ADR 0010): the average kcal
// logged on the days with a Food Entry, plus the weight lost × 7,700 kcal/kg spread over the days. The window runs from
// the first Weigh-in's day up to, not including, the last's, so it has as many days as lie between them. Needs 4
// Weigh-ins spanning 21 days and a Food Entry on 80% of the window's days, and is ignored more than 25% away from the
// Activity Level's estimate
export function measuredTdee({ weighIns, foodDays, estimateKcal }: MeasuredTdeeInput): MeasuredTdee {
  const window = lastWeighIns(weighIns);
  if (window.length < MEASURED_TDEE_WEIGH_INS) {
    return { kind: "not_enough_weigh_ins", weighIns: window.length, needed: MEASURED_TDEE_WEIGH_INS };
  }
  const [first, last] = [window[0], window[window.length - 1]];
  const days = daysBetween(first.date, last.date);
  if (days < MEASURED_TDEE_DAYS) return { kind: "under_3_weeks", days };

  const logged = foodDays.filter(({ date }) => date >= first.date && date < last.date);
  if (logged.length * 100 < days * MEASURED_TDEE_LOGGED_PERCENT) {
    return { kind: "under_80_percent_logged", loggedDays: logged.length, days };
  }

  const averageKcal = logged.reduce((sum, day) => sum + day.kcal, 0) / logged.length;
  const kcal = Math.round(averageKcal + ((first.kg - last.kg) * KCAL_PER_KG) / days);
  if (Math.abs(kcal - estimateKcal) * 100 > estimateKcal * GUARD_PERCENT) {
    return { kind: "outside_guard", kcal, estimateKcal };
  }
  return { kind: "value", kcal };
}

// The next week's kcal starting point for the Daily Targets: from the last one towards the target (Measured TDEE, or
// the Activity Level's estimate without one), at most 150 kcal a week
export function stepStartingKcal(fromKcal: number, toKcal: number): number {
  return fromKcal + Math.max(-WEEKLY_STEP_KCAL, Math.min(WEEKLY_STEP_KCAL, toKcal - fromKcal));
}

// The dates whose Food Entries count towards Measured TDEE: the window of up to the last 8 Weigh-ins
export function measuredTdeeDates(weighIns: readonly WeighIn[]): string[] {
  const window = lastWeighIns(weighIns);
  if (window.length < 2) return [];
  const dates: string[] = [];
  for (let date = window[0].date; date < window[window.length - 1].date; date = dayAfter(date)) dates.push(date);
  return dates;
}
