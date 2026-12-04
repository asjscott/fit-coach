import { describe, expect, it } from "vitest";
import { offersWarmUp } from "./warm-up-offer";

const APP_STARTED = Date.parse("2026-12-04T09:00:00Z");
const workout = (over: object = {}) => ({
  id: "w1",
  startedAt: "2026-12-04T09:10:00Z",
  workoutExercises: [
    {
      id: "a",
      slug: "goblet-squat",
      loadType: "external" as const,
      sets: [],
      planned: { sets: 3, target: { unit: "reps" as const, reps: 10 } },
    },
  ],
  ...over,
});

describe("offersWarmUp (#240)", () => {
  it("opens a planned, Manual or Assessment Workout started now on the warm-up card", () => {
    expect(offersWarmUp(workout(), APP_STARTED, [])).toBe(true);
    expect(offersWarmUp(workout({ workoutExercises: [] }), APP_STARTED, [])).toBe(true);
    expect(offersWarmUp(workout({ assessment: "single" }), APP_STARTED, [])).toBe(true);
  });

  it("doesn't once a Set is logged, so leaving and coming back opens on the Exercise", () => {
    const logged = workout().workoutExercises.map((we) => ({
      ...we,
      sets: [{ kind: "bodyweight" as const, reps: 10, loggedAt: "2026-12-04T09:15:00Z" }],
    }));
    expect(offersWarmUp(workout({ workoutExercises: logged }), APP_STARTED, [])).toBe(false);
  });

  it("doesn't once the warm-up is done or skipped", () => {
    expect(offersWarmUp(workout(), APP_STARTED, ["w1"])).toBe(false);
  });

  it("doesn't for a past Workout or a Recovery Workout", () => {
    expect(offersWarmUp(workout({ pastStart: "2026-12-03T18:00:00Z" }), APP_STARTED, [])).toBe(false);
    const holds = [
      {
        id: "h",
        slug: "pigeon",
        loadType: "timed" as const,
        sets: [],
        planned: { sets: 1, target: { unit: "seconds" as const, seconds: 45 } },
      },
    ];
    expect(offersWarmUp(workout({ workoutExercises: holds }), APP_STARTED, [])).toBe(false);
  });

  it("doesn't for a Workout reopened after the app closed, mid-warm-up or not", () => {
    expect(offersWarmUp(workout({ startedAt: "2026-12-04T08:50:00Z" }), APP_STARTED, [])).toBe(false);
  });
});
