import { supersetGroups, supersetTurn, type PlannedProgress } from "./supersets";

// A card on the Workout screen (#239): the warm-up's (#240), or one Exercise's, or a superset pair's. An Exercise card
// has the ids of its Workout Exercises and where it is among the Exercise cards
export type WorkoutPage =
  | { kind: "warm-up"; label: string }
  | { kind: "exercises"; ids: string[]; position: number; count: number; label: string };

// The Workout screen's cards, swiped between: the warm-up's first while it's offered, then one per Exercise or pair in
// the Workout's order, so an added Exercise is a card after the last
export function workoutPages(
  workoutExercises: readonly PlannedProgress[],
  { warmUp }: { warmUp: boolean },
): WorkoutPage[] {
  const groups = supersetGroups(workoutExercises);
  const exercises = groups.map((group, position): WorkoutPage => ({
    kind: "exercises",
    ids: group.map(({ id }) => id),
    position,
    count: groups.length,
    label: `Exercise ${position + 1} of ${groups.length}`,
  }));
  return warmUp ? [{ kind: "warm-up", label: "Warm-up" }, ...exercises] : exercises;
}

// The card shown: the warm-up's while on it, else the current Workout Exercise's, else the first Exercise card
export function pageShown(
  pages: readonly WorkoutPage[],
  { currentId, onWarmUp }: { currentId: string | null; onWarmUp: boolean },
): number {
  const warmUpAt = pages.findIndex(({ kind }) => kind === "warm-up");
  if (onWarmUp && warmUpAt !== -1) return warmUpAt;
  const current = pages.findIndex((page) => page.kind === "exercises" && page.ids.includes(currentId ?? ""));
  if (current !== -1) return current;
  return Math.max(
    0,
    pages.findIndex(({ kind }) => kind === "exercises"),
  );
}

// The Workout Exercise made current when a swipe or a dot shows a card: its Exercise, or the pair member whose turn it
// is, or the pair's first once both are done. None on the warm-up's card
export function chosenOn(page: WorkoutPage, workoutExercises: readonly PlannedProgress[]): string | undefined {
  if (page.kind === "warm-up") return undefined;
  const members = workoutExercises.filter(({ id }) => page.ids.includes(id));
  return supersetTurn(members)?.id ?? page.ids[0];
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
