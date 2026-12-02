import { z } from "zod";
import { LocalDate } from "./check-in";
import { PrMeasure, Set } from "./workouts";

const slug = z.string().regex(/^[a-z0-9-]+$/);

// One Weigh-in on the weight trend: the day it was weighed, the Monday of its week and the weight in kg, with the
// Waist in cm and the Body Fat % when they were entered with it (spec #226 stories 5 and 7)
export const TrendWeighIn = z.object({
  date: LocalDate,
  week: LocalDate,
  kg: z.number(),
  waistCm: z.number().optional(),
  bodyFatPercent: z.number().optional(),
});
export type TrendWeighIn = z.infer<typeof TrendWeighIn>;

// One week's weight: the mean of its Weigh-ins in kg, to the gram, by the week's Monday
export const WeeklyAverage = z.object({ week: LocalDate, kg: z.number() });
export type WeeklyAverage = z.infer<typeof WeeklyAverage>;

// GET /progress/weight: every Weigh-in, oldest first, for the chart's dots; each week's average, oldest first, for its
// line; and the headline changes in kg (negative is weight lost), read from the weekly averages. Since the first is the
// latest week's less the first's, null under 2 weeks with a Weigh-in; over the last 4 weeks is the latest week's less
// that of the latest week at least 4 weeks before it, null without one
export const WeightTrend = z.object({
  weighIns: z.array(TrendWeighIn),
  weeklyAverages: z.array(WeeklyAverage),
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

// A deload week on the strength graph, its Monday to its Sunday in the user's timezone
export const GraphDeloadWeek = z.object({ from: LocalDate, to: LocalDate });
export type GraphDeloadWeek = z.infer<typeof GraphDeloadWeek>;

// An Assessment that tested the Exercise, by its id, dated when its last Workout started
export const GraphAssessment = z.object({ id: z.uuid(), date: z.iso.datetime() });
export type GraphAssessment = z.infer<typeof GraphAssessment>;

// GET /progress/strength/:slug: one point per Workout with a Set that counts, oldest first, and the Working Level line
// from its log (empty before M12). Kg on the wire. Every Block start (a Monday) and deload week up to this week, from
// all the user's Assessments, and the Assessments that tested this Exercise, oldest first
export const StrengthGraph = z.object({
  slug,
  measure: PrMeasure,
  points: z.array(StrengthPoint),
  workingLevel: z.array(WorkingLevelStep),
  blockStarts: z.array(LocalDate),
  deloadWeeks: z.array(GraphDeloadWeek),
  assessments: z.array(GraphAssessment),
});
export type StrengthGraph = z.infer<typeof StrengthGraph>;
