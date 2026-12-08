import type { Activity, Effort, TrainingLoad, TrainingLoadDay } from "@fit/shared";
import { daysFrom, weekDates } from "./local-dates";
import { isRecoveryWorkout, type LoggedWorkout } from "./recovery-workout";
import { localDateOf } from "./week-ledger";

// Training Load (GLOSSARY.md, ADR 0012): how much one Workout or Activity asked of the user, its minutes × how hard it
// was, 0 to 10 (session RPE, Foster). Advice only: nothing here reaches the plan, a Rest Day or the deload

// A Workout with no answer at Finish counts as 5: skipped, or from before the question (spec #246 stories 43 and 46)
export const SKIPPED_HOW_HARD = 5;
// A Recovery Workout isn't asked and counts as 2 (story 44)
export const RECOVERY_HOW_HARD = 2;
// An Activity's Effort stands for how hard (story 45)
export const EFFORT_HOW_HARD: Record<Effort, number> = { easy: 3, moderate: 5, hard: 7 };

// Fitness and Recent Load weight each day's load over these many days; Form is the one less the other
export const FITNESS_DAYS = 42;
export const RECENT_LOAD_DAYS = 7;
// Nothing shows until this many days after the first Workout or Activity, so a cold start never reads as a jump
// (story 48)
export const TRAINING_LOAD_WAIT_DAYS = 28;

// A week's Training Load over this percentage of the average of the 4 weeks before it is a jump (story 49)
export const JUMP_PERCENT = 130;
export const JUMP_WEEKS_BEFORE = 4;

const MINUTE_MS = 60 * 1000;

export type LoadWorkout = LoggedWorkout & { startedAt: string; endedAt: string; howHard?: number };
export type LoadActivity = Pick<Activity, "date" | "minutes" | "effort">;

// A Workout's Training Load: its minutes from start to end × how hard
export function workoutLoad(workout: LoadWorkout): number {
  const minutes = (Date.parse(workout.endedAt) - Date.parse(workout.startedAt)) / MINUTE_MS;
  const howHard = isRecoveryWorkout(workout) ? RECOVERY_HOW_HARD : (workout.howHard ?? SKIPPED_HOW_HARD);
  return minutes * howHard;
}

export const activityLoad = ({ minutes, effort }: LoadActivity) => minutes * EFFORT_HOW_HARD[effort];

export type LoadHistory = { workouts: readonly LoadWorkout[]; activities: readonly LoadActivity[]; timeZone: string };

// Each local date's Training Load summed, by date: a Workout on the day it started, an Activity on its date. Days with
// none are absent
export function dailyLoads({ workouts, activities, timeZone }: LoadHistory): Map<string, number> {
  const loads = new Map<string, number>();
  const add = (date: string, load: number) => loads.set(date, (loads.get(date) ?? 0) + load);
  for (const workout of workouts) add(localDateOf(new Date(workout.startedAt), timeZone), workoutLoad(workout));
  for (const activity of activities) add(activity.date, activityLoad(activity));
  return loads;
}

// The first date with any Training Load, or null with none
export const firstLoadDate = (loads: ReadonlyMap<string, number>): string | null => [...loads.keys()].sort()[0] ?? null;

// The date Training Load first shows: 4 weeks after the first Workout or Activity, or null with none
export function trainingLoadShowsFrom(loads: ReadonlyMap<string, number>): string | null {
  const first = firstLoadDate(loads);
  return first && daysFrom(first, TRAINING_LOAD_WAIT_DAYS);
}

// A week whose Training Load jumped well past the 4 weeks before it: its load as a percentage of their average, null
// when they had none
export type LoadJump = { percent: number | null };

const weekLoad = (loads: ReadonlyMap<string, number>, monday: string) =>
  weekDates(monday).reduce((sum, date) => sum + (loads.get(date) ?? 0), 0);

// Whether the week starting on `monday` asked much more than usual: its Training Load over 130% of the average of the 4
// weeks before it. Null with no jump, and until those 4 weeks are all history, so a cold start never reads as one.
// Advice only (ADR 0012)
export function loadJump(loads: ReadonlyMap<string, number>, monday: string): LoadJump | null {
  const from = trainingLoadShowsFrom(loads);
  if (!from || from > monday) return null;
  const load = weekLoad(loads, monday);
  const before = Array.from({ length: JUMP_WEEKS_BEFORE }, (_, i) => weekLoad(loads, daysFrom(monday, -7 * (i + 1))));
  const average = before.reduce((sum, week) => sum + week, 0) / JUMP_WEEKS_BEFORE;
  if (load * 100 <= average * JUMP_PERCENT) return null;
  return { percent: average ? Math.round((load / average) * 100) : null };
}

const tenths = (value: number) => Math.round(value * 10) / 10 || 0;

// An exponentially weighted daily average over this many days, from the first day with a load. Each day moves it 1/days
// of the way to that day's load, from zero, and it's divided by the weight its days have so far (TL4): from zero
// alone, Fitness would take months to catch up with Recent Load, so a steady user's Form would read as overreaching
function weightedAverage(days: number) {
  let sum = 0;
  let weight = 0;
  return (load: number) => {
    sum += (load - sum) / days;
    weight += (1 - weight) / days;
    return sum / weight;
  };
}

// Each day from the first with a load to today: its load and the weighted daily averages over 42 days (Fitness) and 7
// (Recent Load), unrounded until shown
export function trainingLoadDays(loads: ReadonlyMap<string, number>, today: string): TrainingLoadDay[] {
  const first = firstLoadDate(loads);
  const days: TrainingLoadDay[] = [];
  const fitnessOf = weightedAverage(FITNESS_DAYS);
  const recentLoadOf = weightedAverage(RECENT_LOAD_DAYS);
  for (let date = first; date && date <= today; date = daysFrom(date, 1)) {
    const load = loads.get(date) ?? 0;
    const fitness = fitnessOf(load);
    const recentLoad = recentLoadOf(load);
    days.push({
      date,
      load: tenths(load),
      fitness: tenths(fitness),
      recentLoad: tenths(recentLoad),
      form: tenths(fitness - recentLoad),
    });
  }
  return days;
}

// What Progress charts (GET /progress/training-load): every day's Fitness, Recent Load and Form once 4 weeks have
// passed since the first Workout or Activity, else when they will
export function trainingLoad(history: LoadHistory, now: Date): TrainingLoad {
  const loads = dailyLoads(history);
  const today = localDateOf(now, history.timeZone);
  const from = trainingLoadShowsFrom(loads);
  if (!from || today < from) return { state: "waiting", from };
  return { state: "ready", days: trainingLoadDays(loads, today) };
}
