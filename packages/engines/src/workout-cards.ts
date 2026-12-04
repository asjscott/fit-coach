import { supersetGroups, type PlannedProgress } from "./supersets";

// The Workout screen's cards (#239): one per Exercise, swiped between, a superset pair on one card. Each card is the
// ids of its Workout Exercises, in the Workout's order, so an added Exercise is a card after the last
export function workoutCards(workoutExercises: readonly PlannedProgress[]): string[][] {
  return supersetGroups(workoutExercises).map((group) => group.map(({ id }) => id));
}

// The card a Workout Exercise is on, or the first when it's on none
export function cardOf(cards: readonly (readonly string[])[], workoutExerciseId: string | null): number {
  return Math.max(
    0,
    cards.findIndex((ids) => workoutExerciseId !== null && ids.includes(workoutExerciseId)),
  );
}

// "Sets 7 of 18" in the top bar: every Set logged, extra ones too, against the Sets the plan has. Nothing planned in a
// Manual Workout or an Assessment
export function setsDoneOfPlanned({ workoutExercises }: { workoutExercises: readonly PlannedProgress[] }) {
  const done = workoutExercises.reduce((count, { sets }) => count + sets.length, 0);
  const withPlan = workoutExercises.filter(({ planned }) => planned);
  const planned = withPlan.length
    ? withPlan.reduce((count, { planned }) => count + (planned?.sets ?? 0), 0)
    : undefined;
  return { done, planned };
}

// End workout is on every card but works only on the last in order, even with Sets left on earlier ones
export const canEndWorkout = (cardCount: number, index: number) => cardCount === 0 || index === cardCount - 1;
