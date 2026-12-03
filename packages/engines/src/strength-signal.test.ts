import type { LoadType, Set } from "@fit/shared";
import { describe, expect, it } from "vitest";
import { strengthSignal } from "./strength-signal";

const loggedAt = "2026-10-01T12:00:00.000Z";
const lifted = (kg: number, reps: number): Set => ({ kind: "external", kg, reps, loggedAt });
const repsDone = (reps: number): Set => ({ kind: "bodyweight", reps, loggedAt });

// A Workout at noon UTC on the date with one Exercise's Sets
const workout = (date: string, slug: string, loadType: LoadType, sets: Set[]) => ({
  startedAt: `${date}T12:00:00.000Z`,
  workoutExercises: [{ slug, loadType, sets }],
});
const squat = (date: string, kg: number) => workout(date, "back-squat", "external", [lifted(kg, 5)]);
const pushUps = (date: string, reps: number) => workout(date, "push-up", "bodyweight", [repsDone(reps)]);
const deadlift = (date: string, kg: number) => workout(date, "deadlift", "external", [lifted(kg, 5)]);

// The 28 days up to Wednesday 28 October are 1 to 28 October; the 28 before, 3 to 30 September
const LATEST = "2026-10-28";
const signal = (workouts: ReturnType<typeof workout>[], deloadWeeks: { from: string; to: string }[] = []) =>
  strengthSignal(workouts, { latestDate: LATEST, deloadWeeks, timeZone: "UTC" });

// The strength signal (spec #226 story 35): each Exercise's best Set by the PR rule in the last 28 days against the 28
// before
describe("strengthSignal", () => {
  it("counts the Exercises whose best Set went up, down or stayed", () => {
    const workouts = [
      squat("2026-09-10", 100),
      squat("2026-09-24", 105),
      squat("2026-10-20", 110),
      pushUps("2026-09-15", 20),
      pushUps("2026-10-15", 18),
      deadlift("2026-09-20", 140),
      deadlift("2026-10-22", 140),
    ];

    expect(signal(workouts)).toEqual({ up: 1, down: 1, compared: 3 });
  });

  it("compares the best Set in each window, not the last", () => {
    // 105 kg's best is in September; October's best of 102 and 98 is lower
    const workouts = [
      squat("2026-09-10", 105),
      squat("2026-09-30", 95),
      squat("2026-10-05", 102),
      squat("2026-10-27", 98),
    ];

    expect(signal(workouts)).toEqual({ up: 0, down: 1, compared: 1 });
  });

  it("compares only Exercises logged in both windows, the 28 days up to the latest Weigh-in and the 28 before", () => {
    const workouts = [
      // 2 September is before the 56 days; 29 October after the latest Weigh-in
      squat("2026-09-02", 90),
      squat("2026-10-10", 100),
      pushUps("2026-09-30", 15),
      pushUps("2026-10-29", 20),
      deadlift("2026-09-03", 120),
      deadlift("2026-10-01", 130),
    ];

    expect(signal(workouts)).toEqual({ up: 1, down: 0, compared: 1 });
  });

  it("leaves out deload weeks, so a deload never reads as getting weaker", () => {
    const workouts = [squat("2026-09-20", 100), squat("2026-10-14", 80), squat("2026-10-20", 102)];

    expect(signal(workouts)).toEqual({ up: 1, down: 0, compared: 1 });
    // With only the deload week's Workout in October, there's nothing to compare
    expect(signal(workouts.slice(0, 2), [{ from: "2026-10-12", to: "2026-10-18" }])).toEqual({
      up: 0,
      down: 0,
      compared: 0,
    });
    expect(signal([...workouts, squat("2026-10-01", 90)], [{ from: "2026-10-12", to: "2026-10-18" }])).toEqual({
      up: 1,
      down: 0,
      compared: 1,
    });
  });

  it("reads a Workout's day in the user's timezone", () => {
    // 1 October 03:00 UTC is still 30 September in New York, in the window before
    const late = { ...squat("2026-10-01", 120), startedAt: "2026-10-01T03:00:00.000Z" };
    const workouts = [squat("2026-09-20", 100), late, squat("2026-10-20", 110)];

    expect(strengthSignal(workouts, { latestDate: LATEST, deloadWeeks: [], timeZone: "America/New_York" })).toEqual({
      up: 0,
      down: 1,
      compared: 1,
    });
  });

  it("leaves out carries and Jumps", () => {
    const workouts = [
      workout("2026-09-20", "farmers-carry", "external", [lifted(30, 1)]),
      workout("2026-10-20", "farmers-carry", "external", [lifted(40, 1)]),
      workout("2026-09-20", "squat-jump", "bodyweight", [repsDone(6)]),
      workout("2026-10-20", "squat-jump", "bodyweight", [repsDone(8)]),
    ];

    expect(signal(workouts)).toEqual({ up: 0, down: 0, compared: 0 });
  });
});
