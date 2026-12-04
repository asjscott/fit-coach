import { describe, expect, it } from "vitest";
import { canEndWorkout, chosenOn, pageShown, setsDoneOfPlanned, workoutPages, type WorkoutPage } from "./workout-cards";

// A Workout Exercise with this many Sets logged, and its plan
const we = (id: string, logged: number, plannedSets?: number, supersetWith?: string) => ({
  id,
  sets: Array.from({ length: logged }, () => ({})),
  ...(plannedSets !== undefined && {
    planned: { sets: plannedSets, target: { unit: "reps" as const, reps: 10 }, ...(supersetWith && { supersetWith }) },
  }),
});

describe("workoutPages (#239, #240)", () => {
  const ids = (pages: readonly WorkoutPage[]) => pages.map((page) => (page.kind === "warm-up" ? "warm-up" : page.ids));

  it("is one card per Exercise in planned order, and one per superset pair", () => {
    const workout = [we("a", 0, 3), we("b", 0, 3, "c"), we("c", 0, 3, "b"), we("d", 0, 2)];
    expect(ids(workoutPages(workout, { warmUp: false }))).toEqual([["a"], ["b", "c"], ["d"]]);
  });

  it("puts an added Exercise on a card after the last one", () => {
    const workout = [we("a", 2, 3), we("b", 0, 3), we("added", 1)];
    expect(ids(workoutPages(workout, { warmUp: false }))).toEqual([["a"], ["b"], ["added"]]);
  });

  it("opens on the warm-up's card while it's offered", () => {
    expect(ids(workoutPages([we("a", 0, 3), we("b", 0, 3)], { warmUp: true }))).toEqual(["warm-up", ["a"], ["b"]]);
  });

  it("names each card for screen readers, counting only the Exercise cards", () => {
    const pages = workoutPages([we("a", 0, 3), we("b", 0, 3, "c"), we("c", 0, 3, "b")], { warmUp: true });
    expect(pages.map(({ label }) => label)).toEqual(["Warm-up", "Exercise 1 of 2", "Exercise 2 of 2"]);
  });
});

describe("pageShown (#239, #240)", () => {
  const workout = [we("a", 0, 3), we("b", 0, 3, "c"), we("c", 0, 3, "b"), we("d", 0, 2)];

  it("is the card of the current Workout Exercise", () => {
    const pages = workoutPages(workout, { warmUp: false });
    expect(pageShown(pages, { currentId: "c", onWarmUp: false })).toBe(1);
    expect(pageShown(pages, { currentId: "d", onWarmUp: false })).toBe(2);
  });

  it("is the first card with none current, or one that's gone", () => {
    const pages = workoutPages(workout, { warmUp: false });
    expect(pageShown(pages, { currentId: null, onWarmUp: false })).toBe(0);
    expect(pageShown(pages, { currentId: "gone", onWarmUp: false })).toBe(0);
  });

  it("is the warm-up's card while on it, and otherwise counts past it", () => {
    const pages = workoutPages(workout, { warmUp: true });
    expect(pageShown(pages, { currentId: "c", onWarmUp: true })).toBe(0);
    expect(pageShown(pages, { currentId: "c", onWarmUp: false })).toBe(2);
    expect(pageShown(pages, { currentId: null, onWarmUp: false })).toBe(1);
  });

  it("is an Exercise's card once the warm-up's card has gone", () => {
    expect(pageShown(workoutPages(workout, { warmUp: false }), { currentId: "a", onWarmUp: true })).toBe(0);
  });
});

describe("chosenOn (#239)", () => {
  it("makes a card's Exercise current", () => {
    const workout = [we("a", 0, 3), we("d", 0, 2)];
    expect(chosenOn(workoutPages(workout, { warmUp: false })[1]!, workout)).toBe("d");
  });

  it("makes current the pair member whose turn it is", () => {
    const workout = [we("b", 2, 3, "c"), we("c", 1, 3, "b")];
    expect(chosenOn(workoutPages(workout, { warmUp: false })[0]!, workout)).toBe("c");
  });

  it("makes the pair's first current once both are done", () => {
    const workout = [we("b", 3, 3, "c"), we("c", 3, 3, "b")];
    expect(chosenOn(workoutPages(workout, { warmUp: false })[0]!, workout)).toBe("b");
  });

  it("makes nothing current on the warm-up's card", () => {
    const workout = [we("a", 0, 3)];
    expect(chosenOn(workoutPages(workout, { warmUp: true })[0]!, workout)).toBeUndefined();
  });
});

describe("setsDoneOfPlanned (#239)", () => {
  it("counts the Sets logged against the Sets planned", () => {
    expect(setsDoneOfPlanned({ workoutExercises: [we("a", 3, 3), we("b", 1, 4), we("c", 0, 3)] })).toEqual({
      done: 4,
      planned: 10,
    });
  });

  it("counts an extra Set and an added Exercise's Sets as done, with nothing planned for them", () => {
    expect(setsDoneOfPlanned({ workoutExercises: [we("a", 4, 3), we("added", 2)] })).toEqual({ done: 6, planned: 3 });
  });

  it("has nothing planned in a Manual Workout or an Assessment", () => {
    expect(setsDoneOfPlanned({ workoutExercises: [we("a", 2), we("b", 1)] })).toEqual({ done: 3, planned: undefined });
  });
});

describe("canEndWorkout (#239)", () => {
  it("is only on the last card in order, even with Sets left earlier", () => {
    expect([0, 1, 2].map((index) => canEndWorkout(3, index))).toEqual([false, false, true]);
  });

  it("is on the one card there is, or with none", () => {
    expect(canEndWorkout(1, 0)).toBe(true);
    expect(canEndWorkout(0, 0)).toBe(true);
  });
});
