import type {
  PrMeasure,
  StrengthPoint,
  WorkingLevelLogEntry,
  WorkingLevelStep,
  WorkingLevelTarget,
  Workout,
} from "@fit/shared";
import { exerciseBySlug } from "./data/exercises";
import { epley } from "./e1rm";
import { daysFrom, startOfLocalDate } from "./local-dates";
import { bestSet, prMeasure } from "./prs";

type GraphWorkout = Pick<Workout, "id" | "startedAt" | "workoutExercises">;

// What the strength graph measures an Exercise by: its PR measure, so a PR is always its highest point so far. null for
// an Exercise with no graph, as it has no PR: a carry, a Recovery Exercise or one the library doesn't know
export const strengthMeasure = (slug: string): PrMeasure | null => prMeasure(exerciseBySlug(slug));

// One point per Workout with a Set that counts by the measure (spec #214 story 42), in the order given
export function strengthPoints(workouts: readonly GraphWorkout[], slug: string, measure: PrMeasure): StrengthPoint[] {
  return workouts.flatMap(({ id, startedAt, ...workout }) => {
    const best = bestSet(workout, slug, measure);
    return best ? [{ workoutId: id, date: startedAt, ...best }] : [];
  });
}

const rounded = (value: number) => Math.round(value * 100) / 100;

// A Working Level as the points measure it: a weighted level's e1RM, as a Set of its load and reps would be worth (past
// 12 reps too, which e1rm refuses) as a light dumbbell's level climbs to 20, or its load on a Ballistic Exercise. null off that scale
function levelValue(target: WorkingLevelTarget, measure: PrMeasure): number | null {
  if (target.unit === "kg") {
    if (measure === "e1rm") return rounded(target.reps === 1 ? target.kg : epley(target.kg, target.reps));
    return measure === "load" ? target.kg : null;
  }
  if (target.unit === "reps") return measure === "reps" ? target.reps : null;
  if (target.unit === "seconds") return measure === "seconds" ? target.seconds : null;
  return null;
}

// The Working Level line (spec #214 stories 55 and 69) from an Exercise's logged moves, oldest first: a step at each
// move. A deload week's lighter target lasts that week, so the line comes back up to the level it lightened the Monday
// after, unless something moved it in the meantime. Nothing is logged for that, as nothing moved
export function workingLevelLine(
  moves: readonly WorkingLevelLogEntry[],
  measure: PrMeasure,
  timeZone: string,
): WorkingLevelStep[] {
  const steps: WorkingLevelStep[] = [];
  moves.forEach((move, i) => {
    steps.push({ date: move.date, value: levelValue(move.to, measure) });
    if (move.cause.kind !== "deload" || !move.from) return;
    const weekEnd = startOfLocalDate(daysFrom(move.cause.weekStart, 7), timeZone);
    const next = moves[i + 1];
    if (!next || Date.parse(next.date) > weekEnd.getTime()) {
      steps.push({ date: weekEnd.toISOString(), value: levelValue(move.from, measure) });
    }
  });
  return steps;
}
