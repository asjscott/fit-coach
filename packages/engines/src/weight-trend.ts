import type { TrendWeighIn, WeightTrend } from "@fit/shared";
import { daysFrom } from "./local-dates";

// A change in kg, to the gram, so 79.6 − 80 reads −0.4
export const kgChange = (to: number, from: number) => Math.round((to - from) * 1000) / 1000;

// The weight trend from every Weigh-in, oldest first, with the change since the first and over the last 4 weeks: from
// the latest Weigh-in in a week at least 4 weeks before the latest's
export function weightTrend(weighIns: readonly TrendWeighIn[]): WeightTrend {
  const latest = weighIns.at(-1);
  const fourWeeksBefore = latest && daysFrom(latest.week, -28);
  const start = fourWeeksBefore && weighIns.filter(({ week }) => week <= fourWeeksBefore).at(-1);
  return {
    weighIns: [...weighIns],
    sinceFirstKg: latest && weighIns.length > 1 ? kgChange(latest.kg, weighIns[0]!.kg) : null,
    lastFourWeeksKg: latest && start ? kgChange(latest.kg, start.kg) : null,
  };
}
