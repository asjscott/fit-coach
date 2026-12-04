import { isGuidedWorkout } from "@fit/engines";
import type { InProgressWorkout } from "@fit/shared";

// Whether the Workout opens on the warm-up card (#240): a planned, Manual or Assessment Workout started since the app
// opened, until its warm-up is done or skipped. Not a past Workout or a Recovery Workout. What's done is kept in memory
// only, so a Workout reopened after the app closed, mid-warm-up or not, opens on its first Exercise card
export function offersWarmUp(
  workout: Pick<InProgressWorkout, "id" | "startedAt" | "pastStart" | "workoutExercises">,
  appStartedAt: number,
  over: readonly string[],
) {
  if (over.includes(workout.id) || workout.pastStart || isGuidedWorkout(workout)) return false;
  return Date.parse(workout.startedAt) >= appStartedAt;
}
