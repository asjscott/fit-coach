import { z } from "zod";
import { LocalDate } from "./check-in";

// One weekly Weigh-in on the weight trend: the day it was weighed, the Monday of its week and the weight in kg
export const TrendWeighIn = z.object({ date: LocalDate, week: LocalDate, kg: z.number() });
export type TrendWeighIn = z.infer<typeof TrendWeighIn>;

// GET /progress/weight: every Weigh-in, oldest first, and the headline changes in kg (negative is weight lost). Since
// the first is the latest less the first, null under 2 Weigh-ins; over the last 4 weeks is the latest less the latest
// Weigh-in at least 4 weeks before it, null without one
export const WeightTrend = z.object({
  weighIns: z.array(TrendWeighIn),
  sinceFirstKg: z.number().nullable(),
  lastFourWeeksKg: z.number().nullable(),
});
export type WeightTrend = z.infer<typeof WeightTrend>;
