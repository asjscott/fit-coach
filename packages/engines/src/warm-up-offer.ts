import { isGuidedWorkout } from "./guided-flow";
import type { InProgressWorkout } from "@fit/shared";

// Whether the Workout opens on the warm-up card (#240): a planned, Manual or Assessment Workout started since the app
// opened, until its warm-up is over or a Set is logged; never a past or Recovery Workout. Kept in memory only, so a
// Workout reopened after the app closed opens on its first Exercise card
export function offersWarmUp(
  workout: Pick<InProgressWorkout, "id" | "startedAt" | "pastStart" | "workoutExercises">,
  appStartedAt: number,
  warmedUp: readonly string[],
) {
  if (warmedUp.includes(workout.id) || workout.pastStart || isGuidedWorkout(workout)) return false;
  if (workout.workoutExercises.some(({ sets }) => sets.length > 0)) return false;
  return Date.parse(workout.startedAt) >= appStartedAt;
}
