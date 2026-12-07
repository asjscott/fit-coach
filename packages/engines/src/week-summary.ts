import type {
  Activity,
  CheckIn,
  Goal,
  LatestAssessment,
  MeasuredTdee,
  NutritionWeek,
  Pr,
  SetTarget,
  TargetsChange,
  TrendWeighIn,
  WeekAverage,
  WeekKcal,
  WeekOffer,
  WeekSummary,
  WeightUnit,
  WorkingLevel,
  WorkingLevelMove,
  Workout,
} from "@fit/shared";
import { WeekGoalCheck } from "@fit/shared";
import { weekOfBlock } from "./block";
import { GOAL_PERCENT, goalKcal } from "./daily-targets";
import { goalCheckAsOf, goalCheckWeeks, goalWeightReached } from "./goal-check";
import { readiness } from "./check-in";
import { daysFrom, startOfLocalDate, weekDates } from "./local-dates";
import { nutrientRange, nutritionRanges, rangeState } from "./nutrition-ranges";
import { offTrackAdvice } from "./off-track-advice";
import { localDateOf, localHourOf, mondayBefore, mondayOf, weekLedger, workoutsInWeek } from "./week-ledger";
import { dailyLoads, loadJump } from "./training-load";
import { loadJumpLine, targetsChangeLine, weekVerdict } from "./week-verdict";
import { weeklyAverages } from "./weekly-averages";
import { CONDITIONING_BUDGET, conditioningMinutes, weeklyBudget } from "./weekly-budget";
import { partFirstWeek, weeklyStreak } from "./weekly-streak";

// The evening starts at 6 pm in the user's timezone: the Day Summary shows from then, and on Sunday the Week Summary of
// the week ending is due (spec #206)
export const EVENING_HOUR = 18;

// The Monday of the week just ended, in the user's timezone: this week from 6 pm on Sunday, and the week before until
// then. The server answers GET /week-summaries/latest with it, and the phone uses it to know when to ask
export function latestWeekSummaryMonday(now: Date, timeZone: string): string {
  const thisWeek = mondayOf(now, timeZone);
  const sunday = weekDates(thisWeek)[6];
  const due = localDateOf(now, timeZone) === sunday && localHourOf(now, timeZone) >= EVENING_HOUR;
  return due ? thisWeek : mondayBefore(thisWeek);
}

// A change of Goal the user made: when, and the Goal it replaced
export type GoalChange = { at: Date; from: Goal };

// The Goal a week's Week Summary is judged against (ADR 0011): the one in force when it was due, at 6 pm on its Sunday,
// so a later change, such as accepting the switch to recomp the week offered, leaves it as it was. That's the Goal the
// first change after then replaced, or the current one with none since
export function weekGoal(goal: Goal, changes: readonly GoalChange[], monday: string, timeZone: string): Goal {
  const due = dueAt(monday, timeZone);
  const after = changes.filter(({ at }) => at.getTime() > due).sort((a, b) => a.at.getTime() - b.at.getTime());
  return after[0]?.from ?? goal;
}

// When a week's Week Summary is due, in ms: 6 pm on its Sunday, the Monday after's midnight less 6 hours, as the clocks
// don't change in between
function dueAt(monday: string, timeZone: string): number {
  return startOfLocalDate(daysFrom(monday, 7), timeZone).getTime() - (24 - EVENING_HOUR) * 60 * 60 * 1000;
}

// Everything a week's Week Summary is worked out from (ADR 0009), loaded by the server
export type WeekSummaryInput = {
  monday: string;
  onboardedAt: Date;
  timeZone: string;
  daysPerWeek: number;
  goal: Goal;
  unit: WeightUnit;
  // From the onboarding week on, for the Weekly Streak
  workouts: readonly Workout[];
  // Every one, by its local date: the week's Conditioning Minutes, beside the Week Ledger,
  // and with the Workouts the Training Load of the week and the 4 before it (ADR 0012)
  activities: readonly Pick<Activity, "date" | "minutes" | "effort">[];
  food: NutritionWeek;
  // For the Block's deload week and the Working Levels; null before the first
  latestAssessment: LatestAssessment;
  weighIn: { kg: number; changeKg: number } | null;
  // This week's Check-ins and the week before's
  checkIns: readonly CheckIn[];
  checkInsBefore: readonly CheckIn[];
  // The week's saved Measured TDEE week (ADR 0010), and the latest one before it; null without
  targets: { week: TargetsWeek | null; before: { measuredTdee: MeasuredTdee } | null };
  // Every Weigh-in, oldest first, for the Goal Check as of the week's Sunday and the Goal Weight reached
  weighIns: readonly TrendWeighIn[];
  // What the week's offer, or the Coach's line on 3 weeks off track, is worked out from (spec #226 stories 41 to 61)
  advice: WeekAdviceInput;
};

// An offer a Week Summary made and the user answered, by its week's Monday
export type AnsweredOffer = { monday: string; offer: WeekOffer };

// The food of the weeks before this one among the 3 the advice reads (goalCheckWeeks), oldest first, null for a week
// before the user onboarded; the offers the user answered; Measured TDEE's starting kcal while the targets start from
// it; the kcal as a percentage of maintenance when a calorie step set it; the Goal Weight; and the user's changes of
// Goal, which judge each of the weeks against its own Goal and start a new count, absent with none
export type WeekAdviceInput = {
  foodBefore: readonly (NutritionWeek | null)[];
  answered: readonly AnsweredOffer[];
  startingKcal?: number;
  kcalPercent?: number;
  goalWeightKg?: number;
  goalChanges?: readonly GoalChange[];
};

// A week's saved Measured TDEE, and the kcal the Daily Targets started from before and after its Weigh-in
export type TargetsWeek = { measuredTdee: MeasuredTdee; previousStartingKcal: number; startingKcal: number };

// A moment on a local date in the timezone: noon UTC, moved half a day when that's another date there
function momentOn(date: string, timeZone: string): Date {
  const noon = new Date(`${date}T12:00:00Z`);
  const there = localDateOf(noon, timeZone);
  if (there === date) return noon;
  return new Date(noon.getTime() + (there > date ? -12 : 12) * 60 * 60 * 1000);
}

// Weekly Streak, at a moment inside the week, so the week counts as the one under way: its own Workouts add to it. A
// week that ended short broke the streak, which the current week never does, so that's 0
function streakOf({ onboardedAt, monday, timeZone, daysPerWeek, workouts }: WeekSummaryInput, done: number): number {
  if (done < daysPerWeek - 1) return 0;
  const inside = momentOn(weekDates(monday)[6], timeZone);
  return weeklyStreak({ workouts, daysPerWeek, onboardedAt: onboardedAt.toISOString(), now: inside, timeZone });
}

// Workouts planned: days per week, pro-rated for the part first week from the day the user onboarded, at least one
function plannedWorkouts({ onboardedAt, monday, timeZone, daysPerWeek }: WeekSummaryInput, partWeek: boolean) {
  if (!partWeek) return daysPerWeek;
  const onboarded = localDateOf(onboardedAt, timeZone);
  const days = weekDates(monday).filter((date) => date >= onboarded).length;
  return Math.max(1, Math.round((daysPerWeek * days) / 7));
}

// The daily average over the days with food logged, against the range of their average target; undefined with none
// logged
function averageOf(food: NutritionWeek, nutrient: "kcal" | "proteinG"): WeekAverage | undefined {
  const logged = food.days.filter((day) => day.logged);
  if (!logged.length) return undefined;
  const mean = (values: number[]) => values.reduce((sum, value) => sum + value, 0) / values.length;
  const average = Math.round(mean(logged.map((day) => day.totals[nutrient])));
  const range = nutrientRange(nutrient, mean(logged.map((day) => day.targets[nutrient])));
  return { average, ...range, state: rangeState(average, range).state };
}

// The week's kcal average, with each logged day's kcal against that day's own range
export function weekKcal(food: NutritionWeek): WeekKcal | undefined {
  const average = averageOf(food, "kcal");
  if (!average) return undefined;
  const days = food.days
    .filter((day) => day.logged)
    .map(({ date, totals, targets }) => {
      const kcal = Math.round(totals.kcal);
      return { date, kcal, state: rangeState(kcal, nutritionRanges(targets).kcal).state };
    });
  return { ...average, days };
}

// Budgeted Muscles at or over their Weekly Budget, out of all of them, and those short of it with their credited Sets;
// absent with no Workouts to credit
function budgetOf({ goal, daysPerWeek, workouts, monday, timeZone }: WeekSummaryInput, done: number) {
  if (!done) return undefined;
  const budget = weeklyBudget(goal, daysPerWeek);
  const ledger = weekLedger(workouts, { monday, timeZone });
  const muscles = Object.entries(budget) as [keyof typeof budget, number][];
  const credited = (muscle: keyof typeof budget) => Math.round((ledger[muscle] ?? 0) * 10) / 10;
  const short = muscles
    .filter(([muscle, sets]) => credited(muscle) < sets)
    .map(([muscle, sets]) => ({ muscle, sets: credited(muscle), budget: sets }));
  return { met: muscles.length - short.length, muscles: muscles.length, short };
}

// The week's Conditioning Minutes against their budget, from the Activities on its dates; absent with none
function conditioningOf({ activities, monday }: WeekSummaryInput) {
  const dates = weekDates(monday);
  const week = activities.filter(({ date }) => dates.includes(date));
  if (!week.length) return undefined;
  return { minutes: conditioningMinutes(week), budget: CONDITIONING_BUDGET };
}

// The Coach's line when the week's Training Load jumped past the 4 weeks before's (spec #246 story 49)
function trainingLoadJumpOf({ workouts, activities, timeZone, monday }: WeekSummaryInput) {
  const jump = loadJump(dailyLoads({ workouts, activities, timeZone }), monday);
  return jump ? { ...jump, line: loadJumpLine(jump) } : undefined;
}

// The PRs the week's Workouts set, one per Exercise: its best that week against its best before the week
function prsOf(weekWorkouts: readonly Workout[]): Pr[] {
  const bySlug = new Map<string, Pr>();
  const inOrder = [...weekWorkouts].sort((a, b) => Date.parse(a.startedAt) - Date.parse(b.startedAt));
  for (const pr of inOrder.flatMap((workout) => workout.prs ?? [])) {
    const first = bySlug.get(pr.slug);
    bySlug.set(pr.slug, first ? { ...pr, previous: first.previous } : pr);
  }
  return [...bySlug.values()];
}

const DIRECTIONS: Partial<Record<string, WorkingLevelMove["direction"]>> = {
  "target-up": "up",
  "seconds-up": "up",
  "load-up": "up",
  "load-down": "down",
  "target-down": "down",
};

// What a Working Level prescribes, without its progress
function targetOf(level: WorkingLevel): SetTarget {
  switch (level.unit) {
    case "kg":
      return { unit: "kg", kg: level.kg, reps: level.reps };
    case "reps":
      return { unit: "reps", reps: level.reps };
    case "seconds":
      return { unit: "seconds", seconds: Math.round(level.seconds) };
    case "band":
      return { unit: "band", level: level.level, reps: level.reps };
  }
}

// The Working Levels a Workout that week moved up or down, in the order they moved. Only each level's last move is
// stored, so a level moved again since is shown as it is now, or not at all when moved in a later week
function movesOf({ latestAssessment, monday, timeZone }: WeekSummaryInput): WorkingLevelMove[] {
  return (latestAssessment?.workingLevels ?? [])
    .flatMap((level) => {
      const direction = level.change && DIRECTIONS[level.change.code];
      const { movedBy } = level;
      if (!direction || !movedBy || mondayOf(new Date(movedBy.startedAt), timeZone) !== monday) return [];
      const change = level.change!.code as WorkingLevelMove["change"];
      return [{ at: movedBy.startedAt, move: { slug: level.slug, direction, change, level: targetOf(level) } }];
    })
    .sort((a, b) => Date.parse(a.at) - Date.parse(b.at))
    .map(({ move }) => move);
}

// The average Readiness of these Check-ins, to a tenth; undefined with none
function averageReadiness(checkIns: readonly CheckIn[]) {
  if (!checkIns.length) return undefined;
  const total = checkIns.reduce((sum, checkIn) => sum + readiness(checkIn), 0);
  return Math.round((total / checkIns.length) * 10) / 10;
}

function readinessOf({ checkIns, checkInsBefore }: WeekSummaryInput) {
  const average = averageReadiness(checkIns);
  if (average === undefined) return undefined;
  const previous = averageReadiness(checkInsBefore);
  return { average, ...(previous !== undefined && { previous }) };
}

function whyTargetsChanged(inUse: boolean, wasInUse: boolean, changeKcal: number): TargetsChange["why"] | undefined {
  if (inUse !== wasInUse) return inUse ? "started" : "stopped";
  if (!changeKcal) return undefined;
  return inUse ? "changed" : "back_to_estimate";
}

// What the week's Weigh-in did to the kcal target: Measured TDEE started or stopped being used, or the target moved
// while in use or stepping back to the estimate. Undefined with no week saved, or when the target held either way
function targetsChangeOf({ targets: { week, before }, goal }: WeekSummaryInput): TargetsChange | undefined {
  if (!week) return undefined;
  const changeKcal = goalKcal(week.startingKcal, goal) - goalKcal(week.previousStartingKcal, goal);
  const why = whyTargetsChanged(week.measuredTdee.kind === "value", before?.measuredTdee.kind === "value", changeKcal);
  if (!why) return undefined;
  const change = { why, changeKcal, measuredTdee: week.measuredTdee };
  return { ...change, line: targetsChangeLine(change) };
}

// The week's offer, or the Coach's line on 3 weeks off track (spec #226 stories 41 to 61, ADR 0011): the offer as
// answered once the user has; none once their Goal has changed since, as an offer acts on the Goal they have now;
// otherwise, one offer a week, the Goal Weight reached first, since the job the calories were set for is done, else
// the advice on the 3 weeks ending with this one, as the data and the targets are now, each judged against its own
// week's Goal. A new count of 3 weeks starts after the latest answered calorie step, and with the first week due after
// the latest change of Goal
function adviceOf(input: WeekSummaryInput): { offer?: WeekOffer; offTrackLine?: string } {
  const { monday, goal, unit, weighIns, food, advice, timeZone } = input;
  const own = advice.answered.find((answered) => answered.monday === monday);
  if (own) return { offer: own.offer };
  const changes = advice.goalChanges ?? [];
  if (changes.some(({ at }) => at.getTime() > dueAt(monday, timeZone))) return {};
  const weekAverageKg = weeklyAverages(weighIns).find(({ week }) => week === monday)?.kg;
  const reached = goalWeightReached(goal, advice.goalWeightKg, weekAverageKg, unit);
  if (reached) return { offer: { ...reached, answer: null } };

  const foods = [...advice.foodBefore, food];
  const weeks = goalCheckWeeks(monday).map((week, i) => {
    const weekFood = foods[i];
    const ownGoal = weekGoal(goal, changes, week, timeZone);
    return {
      monday: week,
      goal: ownGoal,
      goalCheck: goalCheckAsOf(ownGoal, weighIns, weekDates(week)[6], unit),
      kcal: weekFood ? weekKcal(weekFood) : undefined,
    };
  });
  // The first of them due at or after the latest change of Goal; the first with none
  const latestChange = Math.max(...changes.map(({ at }) => at.getTime()));
  const goalFrom = weeks.find((week) => dueAt(week.monday, timeZone) >= latestChange)?.monday;
  const lastAnswered = advice.answered
    .filter(({ offer }) => offer.kind === "kcal_down" || offer.kind === "kcal_up")
    .map((answered) => answered.monday)
    .sort()
    .at(-1);
  const offTrack = offTrackAdvice(weeks, {
    goal,
    kcalPercent: advice.kcalPercent ?? GOAL_PERCENT[goal],
    startingKcal: advice.startingKcal,
    lastAnswered,
    goalFrom,
    unit,
  });
  if (!offTrack) return {};
  if (offTrack.kind === "line") return { offTrackLine: offTrack.line };
  const { offer: kind, kcalPercent, kcal: offerKcal, line } = offTrack;
  return { offer: { kind, line, kcalPercent, kcal: offerKcal, answer: null } };
}

// The Week Summary (GLOSSARY.md) of the week starting on `monday`, part by part, but whether it's been seen. A new
// part is worked out here from WeekSummaryInput, and left out when it has no data
export function weekSummary(input: WeekSummaryInput): Omit<WeekSummary, "seen"> {
  const { onboardedAt, monday, timeZone, workouts, food, latestAssessment, weighIn, unit } = input;
  const partWeek = partFirstWeek(onboardedAt, timeZone) === monday;
  const weekWorkouts = workoutsInWeek(workouts, { monday, timeZone });
  const done = weekWorkouts.length;
  const planned = plannedWorkouts(input, partWeek);
  const kcal = weekKcal(food);
  const protein = averageOf(food, "proteinG");
  const budget = budgetOf(input, done);
  const conditioning = conditioningOf(input);
  const deload =
    weekOfBlock(latestAssessment?.assessment ?? null, momentOn(monday, timeZone), timeZone)?.deload ?? false;
  const prs = prsOf(weekWorkouts);
  const moves = movesOf(input);
  const readiness = readinessOf(input);
  const targetsChange = targetsChangeOf(input);
  // Only a verdict is shown; while a week has no Weigh-in the week has none (spec #226 story 38)
  const asOfSunday = goalCheckAsOf(input.goal, input.weighIns, weekDates(monday)[6], unit);
  const goalCheck = asOfSunday?.state === "verdict" ? asOfSunday : undefined;
  const { offer, offTrackLine } = adviceOf(input);
  const trainingLoadJump = trainingLoadJumpOf(input);
  const coach = weekVerdict({
    workouts: { done, planned },
    partWeek,
    prs: prs.length,
    kcal: kcal?.state,
    protein: protein?.state,
    weighInChangeKg: weighIn?.changeKg,
    deload,
    goalCheck,
    unit,
  });
  return {
    monday,
    sunday: weekDates(monday)[6],
    partWeek,
    workouts: { done, planned },
    streak: streakOf(input, done),
    ...(kcal && { kcal }),
    ...(protein && { protein }),
    ...(budget && { weeklyBudget: budget }),
    ...(conditioning && { conditioning }),
    ...(deload && { deload }),
    ...(prs.length && { prs }),
    ...(moves.length && { moves }),
    ...(weighIn && { weighIn }),
    ...(readiness && { readiness }),
    ...(targetsChange && { targetsChange }),
    // Parsed to leave out its state, keeping whatever else a verdict carries
    ...(goalCheck && { goalCheck: WeekGoalCheck.parse(goalCheck) }),
    ...(offer && { offer }),
    ...(offTrackLine && { offTrackLine }),
    ...(trainingLoadJump && { trainingLoadJump }),
    coach,
  };
}
