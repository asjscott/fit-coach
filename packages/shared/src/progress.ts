import { z } from "zod";
import { LocalDate } from "./check-in";
import { PrMeasure, Set } from "./workouts";

const slug = z.string().regex(/^[a-z0-9-]+$/);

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

// One Exercise on the strength graph's picker: when it was last done and, for the harder variant of a ladder, the
// easier one it moved up from and when: its first Workout on this one, after Sets on the easier one (spec #214 story 51)
export const StrengthExercise = z.object({
  slug,
  lastDone: z.iso.datetime(),
  movedUpFrom: z.object({ slug, date: z.iso.datetime() }).nullable(),
});
export type StrengthExercise = z.infer<typeof StrengthExercise>;

// GET /progress/strength: the Exercises the user has logged Sets on, except those with no PR (carries, Recovery
// Exercises), most recently done first
export const StrengthExercises = z.object({ exercises: z.array(StrengthExercise) });
export type StrengthExercises = z.infer<typeof StrengthExercises>;

// One Workout's point: its best Set by the Exercise's PR measure and what it's worth (kg for e1rm and load)
export const StrengthPoint = z.object({ workoutId: z.uuid(), date: z.iso.datetime(), set: Set, value: z.number() });
export type StrengthPoint = z.infer<typeof StrengthPoint>;

// The Working Level from date until the next step, or today for the last, as the points measure it: a weighted level's
// e1RM (its load for a Ballistic Exercise), or its reps or seconds. null where the level isn't on that scale (a band
// level), so the line breaks there
export const WorkingLevelStep = z.object({ date: z.iso.datetime(), value: z.number().nullable() });
export type WorkingLevelStep = z.infer<typeof WorkingLevelStep>;

// GET /progress/strength/:slug: one point per Workout with a Set that counts, oldest first, and the Working Level line
// from its log (empty before M12). Kg on the wire
export const StrengthGraph = z.object({
  slug,
  measure: PrMeasure,
  points: z.array(StrengthPoint),
  workingLevel: z.array(WorkingLevelStep),
});
export type StrengthGraph = z.infer<typeof StrengthGraph>;
