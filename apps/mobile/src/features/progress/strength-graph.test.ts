import type { StrengthExercise, StrengthGraph } from "@fit/shared";
import { describe, expect, it } from "vitest";
import { pickedExercise, strengthGraphView } from "./strength-graph";

const loggedAt = "2026-12-03T10:30:00.000Z";
const workoutId = (n: number) => `00000000-0000-4000-8000-00000000000${n}`;

// Goblet squats on 1 and 3 December, the second's best Set 100 kg × 5 (Epley 116.67), under a 90 kg × 8 Working Level
const squats: StrengthGraph = {
  slug: "goblet-squat",
  measure: "e1rm",
  points: [
    {
      workoutId: workoutId(1),
      date: "2026-12-01T10:00:00.000Z",
      set: { kind: "external", kg: 90, reps: 8, loggedAt },
      value: 114,
    },
    {
      workoutId: workoutId(2),
      date: "2026-12-03T10:00:00.000Z",
      set: { kind: "external", kg: 100, reps: 5, loggedAt },
      value: 116.67,
    },
  ],
  workingLevel: [{ date: "2026-11-25T10:00:00.000Z", value: 114 }],
};

const exercise = (slug: string, movedUpFrom: StrengthExercise["movedUpFrom"] = null): StrengthExercise => ({
  slug,
  lastDone: "2026-12-03T10:00:00.000Z",
  movedUpFrom,
});

const view = (graph: StrengthGraph, options: Partial<Parameters<typeof strengthGraphView>[1]> = {}) =>
  strengthGraphView(graph, {
    exercise: exercise(graph.slug),
    unit: "kg",
    range: "all",
    today: "2026-12-04",
    timeZone: "UTC",
    locale: "en-GB",
    ...options,
  });

// The strength graph on Progress (spec #214 stories 42 to 58, ticket #219)
describe("the strength graph", () => {
  // Story 54
  it("tells a tapped point's Set and date, with the Workout to open", () => {
    expect(view(squats).details[workoutId(2)]).toEqual({ label: "100 kg × 5 · 3 Dec", workoutId: workoutId(2) });
  });

  // Story 53: loads, and the estimates they plot as, in the user's unit
  it("plots and tells loads in the user's unit", () => {
    const inPounds = view(squats, { unit: "lb" });

    expect(inPounds.details[workoutId(2)]!.label).toBe("220.5 lb × 5 · 3 Dec");
    // 116.67 kg is 257.2 lb
    expect(inPounds.chart.valueTicks.at(-1)!.value).toBeGreaterThanOrEqual(257.2);
    expect(inPounds.chart.valueTicks[0]!.value).toBeLessThanOrEqual(114 / 0.45359237);
  });

  it("says what it plots for each measure", () => {
    expect(view(squats).measureLabel).toBe("Best estimated max from each Workout, kg");
    expect(view({ ...squats, measure: "load" }, { unit: "lb" }).measureLabel).toBe(
      "Heaviest load for 8 reps from each Workout, lb",
    );
    expect(view({ ...squats, measure: "reps", points: [] }).measureLabel).toBe("Most reps in a Set from each Workout");
    expect(view({ ...squats, measure: "seconds", points: [] }).measureLabel).toBe(
      "Longest Set in seconds from each Workout",
    );
  });

  // Story 55: the Working Level line, held until today
  it("draws the Working Level as a line to today", () => {
    const { chart } = view(squats);

    expect(chart.steps).toHaveLength(1);
    expect(chart.steps[0]!.at(-1)).toEqual({ x: 1, y: expect.any(Number) });
  });

  // Story 58
  it("shows a single point on its own", () => {
    const one = view({ ...squats, points: squats.points.slice(1), workingLevel: [] });

    expect(one.chart.points.map(({ id }) => id)).toEqual([workoutId(2)]);
    expect(one.noPoints).toBeNull();
  });

  // Story 51
  it("says which easier variant the harder one moved up from, and when", () => {
    const declines = view(
      { ...squats, slug: "decline-push-up", measure: "reps" },
      { exercise: exercise("decline-push-up", { slug: "push-up", date: "2026-12-03T10:00:00.000Z" }) },
    );

    expect(declines.movedUpFrom).toBe("Moved up from Push-up on 3 Dec");
    expect(view(squats).movedUpFrom).toBeNull();
  });

  it("says why a weighted Exercise has no points when none of its Sets counts", () => {
    expect(view({ ...squats, points: [] }).noPoints).toBe(
      "Points show for Sets of 12 reps or fewer, as they do for PRs.",
    );
    expect(view({ ...squats, measure: "load", points: [] }).noPoints).toBe(
      "Points show for Sets of 8 reps or more, as they do for PRs.",
    );
  });
});

// Story 50: the graph opens on the Exercise chosen last, or the most recently done
describe("the picked Exercise", () => {
  const exercises = [exercise("push-up"), exercise("goblet-squat")];

  it("is the one chosen last, while it's still listed", () => {
    expect(pickedExercise(exercises, "goblet-squat")).toBe("goblet-squat");
  });

  it("is the most recently done when none was chosen, or the choice is gone", () => {
    expect(pickedExercise(exercises, null)).toBe("push-up");
    expect(pickedExercise(exercises, "plank")).toBe("push-up");
    expect(pickedExercise([], null)).toBeNull();
  });
});
