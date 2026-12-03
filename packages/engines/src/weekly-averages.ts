import type { WeeklyAverage, WeighIn } from "@fit/shared";
import { mondayOfDate } from "./local-dates";

// Each week's weight (GLOSSARY.md): the mean of its Weigh-ins, to the gram, one per Monday-to-Sunday week with a
// Weigh-in, by its Monday, oldest first. What Measured TDEE, the weight trend and the Week Summary read in place of
// single Weigh-ins, since a user can weigh in on any day, as often as once a day
export function weeklyAverages(weighIns: readonly WeighIn[]): WeeklyAverage[] {
  const weeks = new Map<string, number[]>();
  for (const { date, kg } of weighIns) {
    const week = mondayOfDate(date);
    weeks.set(week, [...(weeks.get(week) ?? []), kg]);
  }
  return [...weeks]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([week, kgs]) => ({
      week,
      kg: Math.round((kgs.reduce((sum, kg) => sum + kg, 0) / kgs.length) * 1000) / 1000,
    }));
}
