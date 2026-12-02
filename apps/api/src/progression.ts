import {
  exerciseBySlug,
  isSameTarget,
  levelTarget,
  progressWorkingLevel,
  weekOfBlock,
  workingLevelsOn,
} from "@fit/engines";
import { WorkingLevel, type Workout } from "@fit/shared";
import { findLatestAssessment, workingLevels } from "./assessments";
import { client } from "./db";
import { plannedWorkouts } from "./planned-workouts";
import type { OnboardedUser } from "./users";
import { logMoves } from "./working-level-log";

// Progression at upload (#132, ADR 0007): moves the Working Level of each Exercise in the Workout from its own Sets,
// before the Planned Workout is rebuilt, so the next plan uses them. For every upload, retries included: a level moves
// only for a Workout that started after the one that last moved it, so a retry, a late Pending Workout or a past
// Workout never moves it twice or backwards. Nothing before the first Assessment, which sets the first levels
export async function progressWorkingLevels(clerkUserId: string, workout: Workout, user: OnboardedUser) {
  const latest = await findLatestAssessment(clerkUserId);
  const equipmentProfile = user.equipmentProfiles.find(({ isPrimary }) => isPrimary);
  if (!latest || !equipmentProfile) return;

  // As the planner works them out (workingLevelsOn)
  const { assessment } = latest;
  const levels = workingLevelsOn({ workingLevels: latest.workingLevels, assessment, equipmentProfile });
  const stored = new Set(latest.workingLevels.map(({ slug }) => slug));

  const planned = workout.plannedWorkoutId
    ? await plannedWorkouts.findOne({ clerkUserId, id: workout.plannedWorkoutId })
    : null;
  const deloadWeek = weekOfBlock(assessment, new Date(workout.startedAt), user.timeZone)?.deload ?? false;

  const progressions = workout.workoutExercises.flatMap((workoutExercise) => {
    const exercise = exerciseBySlug(workoutExercise.slug);
    const level = levels.get(workoutExercise.slug);
    if (!exercise || !level) return [];
    const progression = progressWorkingLevel({
      level,
      workout,
      workoutExercise,
      exercise,
      equipmentProfile,
      deloadWeek,
      plannedSets: planned?.plannedExercises.find(({ slug }) => slug === exercise.slug)?.sets,
    });
    return progression ? [{ from: level, to: progression.level }] : [];
  });
  if (!progressions.length) return;

  // One transaction with the Working Level log (#215), so a move is logged exactly when it's made: a failed upload's
  // retry moves and logs what this one didn't, and a retry after it finds the level moved and logs nothing
  await client.withSession((session) =>
    session.withTransaction(async () => {
      const moves = [];
      for (const { from, to } of progressions) {
        // Only over the level it moved, so an upload racing another moves it once
        const { slug, movedBy } = from;
        const filter = movedBy
          ? { clerkUserId, slug, "movedBy.workoutId": movedBy.workoutId }
          : { clerkUserId, slug, $or: [{ movedBy: null }, { movedBy: { $exists: false } }] };
        const { matchedCount, upsertedCount } = await workingLevels.replaceOne(
          filter,
          { ...WorkingLevel.parse(to), clerkUserId, assessmentId: assessment.id },
          { upsert: !stored.has(slug), session },
        );
        const moved = matchedCount + upsertedCount > 0;
        const [before, after] = [levelTarget(from), levelTarget(to)];
        if (moved && !isSameTarget(before, after)) {
          moves.push({
            date: workout.startedAt,
            slug,
            from: before,
            to: after,
            cause: { kind: "workout" as const, workoutId: workout.id },
          });
        }
      }
      await logMoves(clerkUserId, moves, session);
    }),
  );
}
