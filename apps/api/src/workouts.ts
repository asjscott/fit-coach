import type { WithId } from "mongodb";
import { type ExerciseDone, findPrs, type LoadWorkout, previousSets } from "@fit/engines";
import { Workout, type PreviousSets, type Pr, type WorkoutsQuery } from "@fit/shared";
import { db } from "./db";

// The shape of a workout document in MongoDB: the Workout with its Workout Exercises
// and Sets nested. The start and end are Dates so they sort and compare by time
type WorkoutDoc = Omit<Workout, "startedAt" | "endedAt"> & {
  clerkUserId: string;
  startedAt: Date;
  endedAt: Date;
  uploadedAt: Date;
};

export const workouts = db.collection<WorkoutDoc>("workouts");

export async function ensureWorkoutIndexes() {
  // The phone generates the id, so a retried upload finds the Workout it already sent
  await workouts.createIndex({ clerkUserId: 1, id: 1 }, { unique: true });
  // History, newest first
  await workouts.createIndex({ clerkUserId: 1, startedAt: -1 });
  // Previous Sets: the newest Workout with a given Exercise
  await workouts.createIndex({ clerkUserId: 1, "workoutExercises.slug": 1, startedAt: -1 });
  // The user's Assessment Workouts
  await workouts.createIndex({ clerkUserId: 1, assessment: 1, startedAt: -1 });
}

// Idempotent on the Workout id: returns the stored Workout if this user already uploaded it. PRs are the server's to
// find, so any the phone sends are dropped
export async function createWorkout(clerkUserId: string, sent: Workout) {
  const workout = { ...sent };
  delete workout.prs;
  const result = await workouts.findOneAndUpdate(
    { clerkUserId, id: workout.id },
    {
      $setOnInsert: {
        ...workout,
        clerkUserId,
        startedAt: new Date(workout.startedAt),
        endedAt: new Date(workout.endedAt),
        uploadedAt: new Date(),
      },
    },
    { upsert: true, returnDocument: "after", includeResultMetadata: true },
  );
  if (!result.value) throw new Error("Failed to create workout");
  return { workout: result.value, created: !result.lastErrorObject?.updatedExisting };
}

// The Workout's PRs, found the first time this is called for it and stored against it, so a retried upload returns the
// same PRs rather than finding them again. Measured against the user's Workouts that started before it, so a past
// Workout counts from its own day
export async function recordPrs(clerkUserId: string, workout: WithId<WorkoutDoc>): Promise<Pr[]> {
  if (workout.prs) return workout.prs;
  const slugs = [...new Set(workout.workoutExercises.map(({ slug }) => slug))];
  const earlier = await workouts
    .find(
      { clerkUserId, "workoutExercises.slug": { $in: slugs }, startedAt: { $lt: workout.startedAt } },
      { projection: { workoutExercises: 1 } },
    )
    .toArray();
  const prs = findPrs(workout, earlier);
  // Only if no other upload of this Workout stored them first: then its PRs are the ones kept
  const stored = await workouts.findOneAndUpdate(
    { _id: workout._id, prs: { $exists: false } },
    { $set: { prs } },
    { returnDocument: "after" },
  );
  return stored?.prs ?? (await workouts.findOne({ _id: workout._id }))?.prs ?? prs;
}

// Where a page starts: after the Workout at (before, beforeId) in newest-first order. With
// no beforeId, every Workout that started at before is treated as already received
function afterCursor({ before, beforeId }: WorkoutsQuery) {
  if (!before) return {};
  const startedAt = new Date(before);
  if (!beforeId) return { startedAt: { $lt: startedAt } };
  return { $or: [{ startedAt: { $lt: startedAt } }, { startedAt, id: { $lt: beforeId } }] };
}

// The user's Workouts newest first (ties broken by id), after the cursor when given
export function findWorkouts(clerkUserId: string, query: WorkoutsQuery) {
  return workouts
    .find({ clerkUserId, ...afterCursor(query) })
    .sort({ startedAt: -1, id: -1 })
    .limit(query.limit)
    .toArray();
}

// The user's Workouts started at or after this moment, for the Week Ledger
export const findWorkoutsSince = (clerkUserId: string, since: Date) =>
  workouts.find({ clerkUserId, startedAt: { $gte: since } }).toArray();

// Every one of the user's Workouts with only what its Training Load needs: its times, how hard, and each Workout
// Exercise's slug and Sets' count, which tell a Recovery Workout
export async function findWorkoutLoads(clerkUserId: string): Promise<LoadWorkout[]> {
  const docs = await workouts
    .find(
      { clerkUserId },
      {
        projection: {
          _id: 0,
          startedAt: 1,
          endedAt: 1,
          howHard: 1,
          "workoutExercises.slug": 1,
          "workoutExercises.sets.kind": 1,
        },
      },
    )
    .toArray();
  return docs.map(({ startedAt, endedAt, howHard, workoutExercises }) => ({
    startedAt: startedAt.toISOString(),
    endedAt: endedAt.toISOString(),
    ...(howHard !== undefined && { howHard }),
    workoutExercises,
  }));
}

// The user's Previous Sets for an Exercise, from their newest Workout that has it, or null when none does
export async function findPreviousSets(clerkUserId: string, slug: string): Promise<PreviousSets | null> {
  const newest = await workouts.findOne(
    { clerkUserId, "workoutExercises.slug": slug },
    { sort: { startedAt: -1, id: -1 } },
  );
  return newest && previousSets([toWorkout(newest)], slug);
}

// One of the user's Workouts, or null when it isn't theirs or doesn't exist
export async function findWorkout(clerkUserId: string, id: string): Promise<Workout | null> {
  const doc = await workouts.findOne({ clerkUserId, id });
  return doc && toWorkout(doc);
}

// The user's Workouts with an Exercise, oldest first (ties broken by id), for its strength graph
export async function findWorkoutsWith(clerkUserId: string, slug: string): Promise<Workout[]> {
  const docs = await workouts
    .find({ clerkUserId, "workoutExercises.slug": slug })
    .sort({ startedAt: 1, id: 1 })
    .toArray();
  return docs.map(toWorkout);
}

// Each Exercise the user has logged Sets on, with the start of their first and latest Workout with it
export async function exercisesDone(clerkUserId: string): Promise<ExerciseDone[]> {
  const done = await workouts
    .aggregate<{ _id: string; first: Date; last: Date }>([
      { $match: { clerkUserId } },
      { $unwind: "$workoutExercises" },
      { $group: { _id: "$workoutExercises.slug", first: { $min: "$startedAt" }, last: { $max: "$startedAt" } } },
    ])
    .toArray();
  return done.map(({ _id, first, last }) => ({ slug: _id, first: first.toISOString(), last: last.toISOString() }));
}

// Deletes the user's Workout; false when it isn't theirs or doesn't exist. No marker is
// kept for a deleted Workout (ADR 0001)
export async function deleteWorkout(clerkUserId: string, id: string) {
  const { deletedCount } = await workouts.deleteOne({ clerkUserId, id });
  return deletedCount === 1;
}

// Convert a database document into the shape the app expects
export function toWorkout({
  id,
  startedAt,
  endedAt,
  assessment,
  plannedWorkoutId,
  workoutExercises,
  howHard,
  prs,
}: WithId<WorkoutDoc>): Workout {
  return Workout.parse({
    id,
    startedAt: startedAt.toISOString(),
    endedAt: endedAt.toISOString(),
    ...(assessment && { assessment }),
    ...(plannedWorkoutId && { plannedWorkoutId }),
    workoutExercises,
    ...(howHard !== undefined && { howHard }),
    ...(prs && { prs }),
  });
}
