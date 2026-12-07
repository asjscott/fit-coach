import { trainingLoad } from "@fit/engines";
import type { TrainingLoad } from "@fit/shared";
import { findActivitiesSince } from "./activities";
import { findUser } from "./users";
import { findWorkoutLoads } from "./workouts";

// The user's Training Load (spec #246, ADR 0012), worked out live from every Workout and Activity as they are now, so a
// late, edited or deleted one counts, and stored nowhere, like the Goal Check
export async function findTrainingLoad(clerkUserId: string): Promise<TrainingLoad> {
  const [user, workouts, activities] = await Promise.all([
    findUser(clerkUserId),
    findWorkoutLoads(clerkUserId),
    findActivitiesSince(clerkUserId, new Date(0)),
  ]);
  return trainingLoad({ workouts, activities, timeZone: user?.timeZone ?? "UTC" }, new Date());
}
