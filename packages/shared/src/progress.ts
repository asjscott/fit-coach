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
// The Goal's Target Rate on the weight chart (spec #226 story 11): from 28 days before the latest Weigh-in, at the
// weight the Goal Check's fitted line is that day, sloping at the Target Rate's two ends in kg a week, to the gram
export const TargetBand = z.object({
  from: LocalDate,
  kg: z.number(),
  kgPerWeek: z.object({ min: z.number(), max: z.number() }),
});
export type TargetBand = z.infer<typeof TargetBand>;

// The Target Rate band is null with under 2 days' Weigh-ins in the 28 days up to the latest, or before onboarding
export const WeightTrend = z.object({
  weighIns: z.array(TrendWeighIn),
  weeklyAverages: z.array(WeeklyAverage),
  sinceFirstKg: z.number().nullable(),
  lastFourWeeksKg: z.number().nullable(),
  targetBand: TargetBand.nullable(),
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

// A Goal's Target Rate (ADR 0011): the band of weekly weight change it aims for, as % of body weight a week, min the
// more negative end: lose_fat −1.0 to −0.5, build_muscle 0.1 to 0.5, recomp and athletic −0.25 to 0.25
export const TargetRate = z.object({ min: z.number(), max: z.number() });
export type TargetRate = z.infer<typeof TargetRate>;

// How the weight rate sits against the Goal's Target Rate (spec #226 story 26)
export const GoalVerdict = z.enum(["on_track", "slower", "faster", "wrong_way"]);
export type GoalVerdict = z.infer<typeof GoalVerdict>;

// Which way a Waist or Body Fat is going over the last 28 days (spec #226 stories 24 and 25), and the fitted line's
// change over them: cm of Waist, points of Body Fat, to a hundredth
export const MeasureChange = z.object({ direction: z.enum(["up", "down", "steady"]), change: z.number() });
export type MeasureChange = z.infer<typeof MeasureChange>;

// The strength signal (spec #226 story 35): of the Exercises compared, how many's best Sets went up and down
export const StrengthSignal = z.object({ up: z.number(), down: z.number(), compared: z.number() });
export type StrengthSignal = z.infer<typeof StrengthSignal>;

// GET /progress/goal-check (spec #226 story 37, ADR 0011): the verdict, its wording ("On track: weight steady, waist down
// 1.5 cm"), the rate as % of body weight a week to a hundredth and the Goal's Target Rate, with the Waist and Body Fat
// changes and the strength signal where there are any to give; or, while one of the last 3 weeks has no Weigh-in, the
// earliest such week's Monday and what to do about it
export const GoalCheck = z.discriminatedUnion("state", [
  z.object({
    state: z.literal("verdict"),
    verdict: GoalVerdict,
    wording: z.string(),
    percentPerWeek: z.number(),
    targetRate: TargetRate,
    waist: MeasureChange.optional(),
    bodyFat: MeasureChange.optional(),
    strength: StrengthSignal.optional(),
    // How far away the Goal Weight is at this rate (spec #226 story 58), in whole weeks from the latest week's average,
    // and the line saying so ("About 9 weeks to 165 lb at this rate"); absent without one, going the wrong way, or
    // under 0.1% a week
    goalWeight: z.object({ kg: z.number(), weeks: z.int(), line: z.string() }).optional(),
  }),
  // No verdict, and why: the week with no Weigh-in when it's one week, absent for a new account's first weeks or once
  // Weigh-ins stopped, which the wording says
  z.object({
    state: z.literal("missing_week"),
    week: LocalDate.optional(),
    wording: z.string(),
    targetRate: TargetRate,
  }),
]);
export type GoalCheck = z.infer<typeof GoalCheck>;

// One day of Training Load (spec #246 stories 42 to 48, ADR 0012): the day's load, its minutes × how hard summed over
// its Workouts and Activities, and Fitness (42 days), Recent Load (7 days) and Form (Fitness − Recent Load),
// each to a tenth
export const TrainingLoadDay = z.object({
  date: LocalDate,
  load: z.number(),
  fitness: z.number(),
  recentLoad: z.number(),
  form: z.number(),
});
export type TrainingLoadDay = z.infer<typeof TrainingLoadDay>;

// GET /progress/training-load, worked out live and advice only: every day from the first Workout or Activity to today,
// oldest first, once 4 weeks have passed since it; until then the date it shows from, null with no Workout or Activity
export const TrainingLoad = z.discriminatedUnion("state", [
  z.object({ state: z.literal("ready"), days: z.array(TrainingLoadDay) }),
  z.object({ state: z.literal("waiting"), from: LocalDate.nullable() }),
]);
export type TrainingLoad = z.infer<typeof TrainingLoad>;
