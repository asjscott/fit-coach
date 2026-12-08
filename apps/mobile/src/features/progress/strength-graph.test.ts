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
  blockStarts: [],
  deloadWeeks: [],
  assessments: [],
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

  // #245: reps and seconds are whole, so their axis never steps by less than 1; loads can
  it("steps a reps or seconds axis by whole numbers", () => {
    const set = (reps: number) => ({ kind: "bodyweight" as const, reps, loggedAt });
    const pushUps: StrengthGraph = {
      ...squats,
      slug: "push-up",
      measure: "reps",
      points: [
        { workoutId: workoutId(1), date: "2026-12-01T10:00:00.000Z", set: set(5), value: 5 },
        { workoutId: workoutId(2), date: "2026-12-03T10:00:00.000Z", set: set(6), value: 6 },
      ],
      workingLevel: [],
    };
    const ticks = (graph: StrengthGraph) => view(graph).chart.valueTicks.map(({ value }) => value);

    expect(ticks(pushUps)).toEqual([5, 6]);
    expect(ticks({ ...pushUps, measure: "seconds" })).toEqual([5, 6]);
    expect(ticks({ ...pushUps, measure: "load" })).toEqual([5, 5.25, 5.5, 5.75, 6]);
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

// Blocks, deload weeks and Assessments (stories 59 to 62, ticket #220): a Block that started on 2 November with its
// Assessment on Tuesday 3 November, the deload week of 30 November and the next Block from 7 December
describe("the strength graph's Blocks and Assessments", () => {
  const assessmentId = "00000000-0000-4000-8000-0000000000aa";
  const blocks: StrengthGraph = {
    ...squats,
    points: [
      { ...squats.points[0]!, date: "2026-11-03T10:00:00.000Z" },
      { ...squats.points[1]!, date: "2026-12-08T10:00:00.000Z" },
    ],
    blockStarts: ["2026-11-02", "2026-12-07"],
    deloadWeeks: [{ from: "2026-11-30", to: "2026-12-06" }],
    assessments: [{ id: assessmentId, date: "2026-11-03T09:00:00.000Z" }],
  };
  const today = "2026-12-12";

  // Story 59, on the plot from the first point: 2 November's Block start is before it
  it("draws a line at each Block start on the plot", () => {
    const { chart } = view(blocks, { today });

    expect(chart.lines).toEqual([{ id: "block-2026-12-07", x: 34 / 39 }]);
  });

  // Story 60
  it("shades each deload week, labelled Deload with its dates when tapped", () => {
    const shown = view(blocks, { today });

    expect(shown.chart.bands).toEqual([{ id: "deload-2026-11-30", x: 27 / 39, width: 7 / 39 }]);
    expect(shown.deloads["deload-2026-11-30"]).toEqual({ label: "Deload", dates: "30 Nov\u2009–\u20096 Dec" });
  });

  // Stories 61 and 62: on the Assessment's day, its results to open by its id
  it("marks each Assessment that tested the Exercise, by its id, on its day", () => {
    const shown = view(blocks, { today });

    expect(shown.chart.markers).toEqual([{ id: assessmentId, x: 0 }]);
    expect(shown.assessments[assessmentId]).toEqual({ label: "Assessment on 3 Nov, open its results" });
  });

  it("dates an Assessment by the user's day, not UTC's", () => {
    const late = { ...blocks, assessments: [{ id: assessmentId, date: "2026-11-04T03:00:00.000Z" }] };

    expect(view(late, { today, timeZone: "America/New_York" }).assessments[assessmentId]!.label).toBe(
      "Assessment on 3 Nov, open its results",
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
