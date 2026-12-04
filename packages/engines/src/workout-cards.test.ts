import { describe, expect, it } from "vitest";
import { cardOf, canEndWorkout, setsDoneOfPlanned, workoutCards } from "./workout-cards";

// A Workout Exercise with this many Sets logged, and its plan
const we = (id: string, logged: number, plannedSets?: number, supersetWith?: string) => ({
  id,
  sets: Array.from({ length: logged }, () => ({})),
  ...(plannedSets !== undefined && {
    planned: { sets: plannedSets, target: { unit: "reps" as const, reps: 10 }, ...(supersetWith && { supersetWith }) },
  }),
});

describe("workoutCards (#239)", () => {
  it("is one card per Exercise in planned order, and one per superset pair", () => {
    const workout = [we("a", 0, 3), we("b", 0, 3, "c"), we("c", 0, 3, "b"), we("d", 0, 2)];
    expect(workoutCards(workout)).toEqual([["a"], ["b", "c"], ["d"]]);
  });

  it("puts an added Exercise on a card after the last one", () => {
    expect(workoutCards([we("a", 2, 3), we("b", 0, 3), we("added", 1)])).toEqual([["a"], ["b"], ["added"]]);
  });

  it("finds the card a Workout Exercise is on", () => {
    const cards = [["a"], ["b", "c"], ["d"]];
    expect(cardOf(cards, "c")).toBe(1);
    expect(cardOf(cards, "d")).toBe(2);
    expect(cardOf(cards, null)).toBe(0);
    expect(cardOf(cards, "gone")).toBe(0);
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
