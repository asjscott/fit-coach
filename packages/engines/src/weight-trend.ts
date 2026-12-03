import type { TrendWeighIn, WeightTrend } from "@fit/shared";
import { daysFrom } from "./local-dates";
import { weeklyAverages } from "./weekly-averages";

// A change in kg, to the gram, so 79.6 − 80 reads −0.4
export const kgChange = (to: number, from: number) => Math.round((to - from) * 1000) / 1000;

// The weight trend from every Weigh-in, oldest first: each for its dot, the weekly averages for the line, and the
// changes read from those averages, since the first week and over the last 4 weeks: from the latest week with a
// Weigh-in at least 4 weeks before the latest's, so one light morning doesn't move them (spec #226 stories 9 and 10)
export function weightTrend(weighIns: readonly TrendWeighIn[]): Omit<WeightTrend, "targetBand"> {
  const weeks = weeklyAverages(weighIns);
  const latest = weeks.at(-1);
  const fourWeeksBefore = latest && daysFrom(latest.week, -28);
  const start = fourWeeksBefore && weeks.filter(({ week }) => week <= fourWeeksBefore).at(-1);
  return {
    weighIns: [...weighIns],
    weeklyAverages: weeks,
    sinceFirstKg: latest && weeks.length > 1 ? kgChange(latest.kg, weeks[0]!.kg) : null,
    lastFourWeeksKg: latest && start ? kgChange(latest.kg, start.kg) : null,
  };
}
