import { blocksUntil, exerciseBySlug, strengthMeasure, strengthPoints, workingLevelLine } from "@fit/engines";
import type { StrengthExercise, StrengthGraph } from "@fit/shared";
import { findAssessments } from "./assessments";
import { findUser } from "./users";
import { findWorkingLevelMoves } from "./working-level-log";
import { exercisesDone, findWorkoutsWith } from "./workouts";

// The strength graph's picker (spec #214 story 49): the Exercises with Sets that have a graph, most recently done first.
// A ladder's harder variant links to the easier one when the user did that first; it moved up on its own first Workout
export async function strengthExercises(clerkUserId: string): Promise<StrengthExercise[]> {
  const done = (await exercisesDone(clerkUserId)).filter(({ _id }) => strengthMeasure(_id));
  const firstDone = new Map(done.map(({ _id, first }) => [_id, first]));
  return done
    .sort((a, b) => b.last.getTime() - a.last.getTime() || a._id.localeCompare(b._id))
    .map(({ _id: slug, first, last }) => {
      // A rung of a ladder: the easier variant moves up to this one, as the Coach moves it (plan-workout.ts)
      const easier = exerciseBySlug(slug)?.regression;
      const isRung = !!easier && exerciseBySlug(easier)?.progression === slug;
      const easierFirst = isRung ? firstDone.get(easier) : undefined;
      return {
        slug,
        lastDone: last.toISOString(),
        movedUpFrom: isRung && easierFirst && easierFirst < first ? { slug: easier, date: first.toISOString() } : null,
      };
    });
}

// One Exercise's strength graph, or null for one with no graph (a carry, a Recovery Exercise, an unknown slug). Blocks
// and deload weeks are the user's, from every Assessment; the markers are the Assessments that tested this Exercise, as
// keptByRetake reads "tested": a pattern it didn't estimate, tested with this Exercise
export async function strengthGraph(clerkUserId: string, slug: string): Promise<StrengthGraph | null> {
  const measure = strengthMeasure(slug);
  if (!measure) return null;
  const [workouts, moves, user, assessments] = await Promise.all([
    findWorkoutsWith(clerkUserId, slug),
    findWorkingLevelMoves(clerkUserId, slug),
    findUser(clerkUserId),
    findAssessments(clerkUserId),
  ]);
  const timeZone = user?.timeZone ?? "UTC";
  return {
    slug,
    measure,
    points: strengthPoints(workouts, slug, measure),
    workingLevel: workingLevelLine(moves, measure, timeZone),
    ...blocksUntil(assessments, new Date(), timeZone),
    assessments: assessments
      .filter(({ patterns }) => Object.values(patterns).some((pattern) => !pattern.estimated && pattern.slug === slug))
      .map(({ id, lastStartedAt }) => ({ id, date: lastStartedAt })),
  };
}
