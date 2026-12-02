import type { StrengthSignal, Workout } from "@fit/shared";
import type { DeloadWeek } from "./block";
import { exerciseBySlug } from "./data/exercises";
import { GOAL_RATE_DAYS } from "./goal-check";
import { isJump } from "./jumps";
import { daysFrom } from "./local-dates";
import { bestSet } from "./prs";
import { strengthMeasure } from "./strength-graph";
import { localDateOf } from "./week-ledger";

type SignalWorkout = Pick<Workout, "startedAt" | "workoutExercises">;

// Each Exercise's best Set's value by the PR rule in these Workouts, leaving out carries, Recovery Exercises and Jumps,
// which have no strength graph to read
function bestValues(workouts: readonly SignalWorkout[]): Map<string, number> {
  const best = new Map<string, number>();
  for (const workout of workouts) {
    for (const { slug } of workout.workoutExercises) {
      const exercise = exerciseBySlug(slug);
      const measure = strengthMeasure(slug);
      if (!exercise || !measure || isJump(exercise)) continue;
      const value = bestSet(workout, slug, measure)?.value;
      if (value !== undefined) best.set(slug, Math.max(value, best.get(slug) ?? value));
    }
  }
  return best;
}

// The strength signal (spec #226 story 35, ADR 0011): for each Exercise logged in both the 28 days up to and including
// latestDate, the latest Weigh-in's, and the 28 before, whether its best Set by the PR rule (the strength graph's
// points) went up or down. Workouts in a deload week are left out, so a deload never reads as getting weaker; so are
// carries and Jumps. Days are the user's
export function strengthSignal(
  workouts: readonly SignalWorkout[],
  { latestDate, deloadWeeks, timeZone }: { latestDate: string; deloadWeeks: readonly DeloadWeek[]; timeZone: string },
): StrengthSignal {
  const recentFrom = daysFrom(latestDate, 1 - GOAL_RATE_DAYS);
  const earlierFrom = daysFrom(recentFrom, -GOAL_RATE_DAYS);
  const dated = workouts
    .map((workout) => ({ workout, date: localDateOf(new Date(workout.startedAt), timeZone) }))
    .filter(({ date }) => date >= earlierFrom && date <= latestDate)
    .filter(({ date }) => !deloadWeeks.some(({ from, to }) => date >= from && date <= to));
  const earlier = bestValues(dated.filter(({ date }) => date < recentFrom).map(({ workout }) => workout));
  const recent = bestValues(dated.filter(({ date }) => date >= recentFrom).map(({ workout }) => workout));

  const signal = { up: 0, down: 0, compared: 0 };
  for (const [slug, value] of recent) {
    const before = earlier.get(slug);
    if (before === undefined) continue;
    signal.compared += 1;
    if (value > before) signal.up += 1;
    if (value < before) signal.down += 1;
  }
  return signal;
}
