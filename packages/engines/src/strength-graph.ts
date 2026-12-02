import type {
  Assessment,
  GraphAssessment,
  PrMeasure,
  StrengthExercise,
  StrengthPoint,
  WorkingLevelLogEntry,
  WorkingLevelStep,
  WorkingLevelTarget,
  Workout,
} from "@fit/shared";
import { testedSlugs } from "./block";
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
// after, unless something moved it in the meantime. Nothing is logged for that, as nothing moved. A move in the week
// after (a retest the next day, say) is where the line goes straight to, so it doesn't spike up for a day or two. Nor
// is a Workout's move that an Assessment replaces within a day drawn, such as the new Block's first Workout the day
// before its retest
export function workingLevelLine(
  moves: readonly WorkingLevelLogEntry[],
  measure: PrMeasure,
  timeZone: string,
): WorkingLevelStep[] {
  const steps: WorkingLevelStep[] = [];
  moves.forEach((move, i) => {
    if (replacedByAssessment(move, moves[i + 1])) return;
    steps.push({ date: move.date, value: levelValue(move.to, measure) });
    if (move.cause.kind !== "deload" || !move.from) return;
    const weekEnd = startOfLocalDate(daysFrom(move.cause.weekStart, 7), timeZone);
    const next = moves[i + 1];
    const weekAfterEnd = startOfLocalDate(daysFrom(move.cause.weekStart, 14), timeZone);
    if (!next || Date.parse(next.date) >= weekAfterEnd.getTime()) {
      steps.push({ date: weekEnd.toISOString(), value: levelValue(move.from, measure) });
    }
  });
  return steps;
}

const replacedByAssessment = (move: WorkingLevelLogEntry, next: WorkingLevelLogEntry | undefined) =>
  move.cause.kind === "workout" &&
  next?.cause.kind === "assessment" &&
  Date.parse(next.date) - Date.parse(move.date) <= 24 * 60 * 60 * 1000;

// An Exercise the user logged Sets on, with when its first and last Workouts started (ISO)
export type ExerciseDone = { slug: string; first: string; last: string };

// The strength graph's picker (spec #214 story 49): the Exercises with a graph, most recently done first. A ladder's
// harder variant links to the easier one when the user did that first; it moved up on its own first Workout (story 51)
export function strengthExercises(done: readonly ExerciseDone[]): StrengthExercise[] {
  const graphed = done.filter(({ slug }) => strengthMeasure(slug));
  const firstDone = new Map(graphed.map(({ slug, first }) => [slug, first]));
  return graphed
    .sort((a, b) => b.last.localeCompare(a.last) || a.slug.localeCompare(b.slug))
    .map(({ slug, first, last }) => {
      // A rung of a ladder: the easier variant moves up to this one, as the Coach moves it (plan-workout.ts)
      const easier = exerciseBySlug(slug)?.regression;
      const isRung = !!easier && exerciseBySlug(easier)?.progression === slug;
      const easierFirst = isRung ? firstDone.get(easier) : undefined;
      return {
        slug,
        lastDone: last,
        movedUpFrom: easier && easierFirst && easierFirst < first ? { slug: easier, date: first } : null,
      };
    });
}

// The strength graph's Assessment markers: the Assessments that tested the Exercise, as keptByRetake reads "tested"
export const assessmentsTesting = (
  assessments: readonly Pick<Assessment, "id" | "lastStartedAt" | "patterns">[],
  slug: string,
): GraphAssessment[] =>
  assessments
    .filter((assessment) => testedSlugs(assessment).includes(slug))
    .map(({ id, lastStartedAt }) => ({ id, date: lastStartedAt }));
