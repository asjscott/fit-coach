import { z } from "zod";
import { LocalDate } from "./check-in";
import { Muscle } from "./exercises";
import { MeasuredTdee } from "./measured-tdee";
import { SetTarget } from "./planned-workouts";
import { GoalCheck } from "./progress";
import { Pr } from "./workouts";

const RangeStateName = z.enum(["below", "in", "over"]);

// A week's daily average of kcal or protein against the range of the days' targets, over the days with food logged
export const WeekAverage = z.object({
  average: z.number(),
  min: z.number(),
  max: z.number(),
  state: RangeStateName,
});
export type WeekAverage = z.infer<typeof WeekAverage>;

// The week's kcal: the average, and each day with food logged against that day's own range
export const WeekKcal = WeekAverage.extend({
  days: z.array(z.object({ date: LocalDate, kcal: z.number(), state: RangeStateName })),
});
export type WeekKcal = z.infer<typeof WeekKcal>;

// An Exercise whose Working Level a Workout that week moved up or down, why, and the level it's at now
export const WorkingLevelMove = z.object({
  slug: z.string(),
  direction: z.enum(["up", "down"]),
  // The ProgressionChange codes that move a level up or down
  change: z.enum(["target-up", "seconds-up", "load-up", "load-down", "target-down"]),
  level: SetTarget,
});
export type WorkingLevelMove = z.infer<typeof WorkingLevelMove>;

// What the week's Weigh-in did to the Daily Targets' kcal (ADR 0010): how far the kcal target moved, and why. Measured
// TDEE started being used, changed, stopped being used, or, after it stopped, the target is still stepping back to the
// Activity Level's estimate. `measuredTdee` is the week's result, and `line` the Coach's line on it, from a template
export const TargetsChange = z.object({
  why: z.enum(["started", "changed", "stopped", "back_to_estimate"]),
  changeKcal: z.int(),
  measuredTdee: MeasuredTdee,
  line: z.string(),
});
export type TargetsChange = z.infer<typeof TargetsChange>;

// A Goal Check with a verdict, as GET /progress/goal-check gives it, without its state
export const WeekGoalCheck = GoalCheck.options[0].omit({ state: true });
export type WeekGoalCheck = z.infer<typeof WeekGoalCheck>;

// What a Week Summary can offer (spec #226): a calorie step down or up after 3 weeks off track, or switching the Goal to
// recomp once Goal Weight is reached
export const OfferKind = z.enum(["kcal_down", "kcal_up", "switch_to_recomp"]);
export type OfferKind = z.infer<typeof OfferKind>;

// The user's answer to an offer: it can only be answered once
export const OfferAnswer = z.enum(["accepted", "not_now"]);
export type OfferAnswer = z.infer<typeof OfferAnswer>;

// An offer on a Week Summary, with the Coach's question, and the user's answer once given (null before). A calorie step
// carries the kcal as a percentage of maintenance before and after it, and the kcal target after
export const WeekOffer = z.object({
  kind: OfferKind,
  line: z.string(),
  kcalPercent: z.object({ from: z.int(), to: z.int() }).optional(),
  kcal: z.int().optional(),
  answer: OfferAnswer.nullable(),
});
export type WeekOffer = z.infer<typeof WeekOffer>;

// Body for POST /week-summaries/:monday/offer
export const OfferAnswerUpload = z.object({ answer: OfferAnswer });
export type OfferAnswerUpload = z.infer<typeof OfferAnswerUpload>;

// GET /week-summaries/:monday: the Week Summary (GLOSSARY.md), worked out live each time it's asked for (ADR 0009).
// Each optional part is left out when it has no data, never shown as zero. New parts are added here as optional fields
export const WeekSummary = z.object({
  // The week, Monday to Sunday in the user's timezone
  monday: LocalDate,
  sunday: LocalDate,
  // Whether this user has seen this week's summary, on either phone
  seen: z.boolean(),
  // The week the user onboarded in after its Monday, part of a week, whose planned Workouts are pro-rated
  partWeek: z.boolean(),
  // Workouts finished, Recovery Workouts included, against the days per week (pro-rated for a part week)
  workouts: z.object({ done: z.int(), planned: z.int() }),
  // The Weekly Streak as the week ended: 0 when the week missed it
  streak: z.int(),
  // Only the days with food logged count; absent with none
  kcal: WeekKcal.optional(),
  protein: WeekAverage.optional(),
  // Budgeted Muscles whose credited Sets reached their Weekly Budget, out of all of them; absent with no Workouts.
  // The Muscles short of it are listed with their credited Sets against their budget
  weeklyBudget: z
    .object({
      met: z.int(),
      muscles: z.int(),
      short: z.array(z.object({ muscle: Muscle, sets: z.number(), budget: z.int() })),
    })
    .optional(),
  // The week's Conditioning Minutes (moderate-equivalent, rounded) against their budget of 150, counted beside the
  // Week Ledger (ADR 0012); absent with no Activities that week
  conditioning: z.object({ minutes: z.int(), budget: z.int() }).optional(),
  // The Block's deload week, lighter on purpose; absent on any other week, and before the first Assessment
  deload: z.literal(true).optional(),
  // PRs set by the week's Workouts; absent with none
  prs: z.array(Pr).min(1).optional(),
  // Working Levels that Workouts that week moved up or down; absent with none
  moves: z.array(WorkingLevelMove).min(1).optional(),
  // The average of the week's Weigh-ins and its change since the latest week's before it; absent without both
  weighIn: z.object({ kg: z.number(), changeKg: z.number() }).optional(),
  // The average Readiness of the week's Check-ins (3 to 15), and the week before's when it had any; absent with none
  readiness: z.object({ average: z.number(), previous: z.number().optional() }).optional(),
  // Measured TDEE moved the kcal target that week, or started or stopped being used; absent when nothing changed. Only
  // the screen shows it, never the card
  targetsChange: TargetsChange.optional(),
  // The Goal Check's verdict as of the week's Sunday (spec #226 stories 38 and 39), from the Weigh-ins up to then as
  // they are now; absent while one of its last 3 weeks has no Weigh-in
  goalCheck: WeekGoalCheck.optional(),
  // An offer the week's summary makes, answered or not; absent with none (spec #226 stories 42 to 48)
  offer: WeekOffer.optional(),
  // The Coach's line on why the weight has been off track for 3 weeks, when there's no offer to make (stories 44 to
  // 47 and 51); absent otherwise
  offTrackLine: z.string().optional(),
  // The week's Training Load as a percentage of the average of the 4 weeks before (null when they had none) and the
  // Coach's line on it, when it was over 130% (spec #246 story 49, ADR 0012). Advice only; absent with no jump, and
  // until there are 4 weeks of history before the week
  trainingLoadJump: z.object({ percent: z.int().nullable(), line: z.string() }).optional(),
  // The Coach's sentence on the week and the line under it, from templates (weekVerdict in @fit/engines)
  coach: z.object({ sentence: z.string(), line: z.string() }),
});
export type WeekSummary = z.infer<typeof WeekSummary>;

// What GET /week-summaries/:monday takes: a Monday, or "latest" for the week just ended
export const WeekSummaryMonday = z.union([z.literal("latest"), LocalDate]);
