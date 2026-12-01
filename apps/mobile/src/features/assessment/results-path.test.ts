import { describe, expect, it } from "vitest";
import { assessmentResultsPath } from "./results-path";

// #218: the results screen opens the newest Assessment, or the one a Workout's detail or a graph marker names
describe("assessmentResultsPath", () => {
  it("asks for the newest Assessment when none is named", () => {
    expect(assessmentResultsPath({})).toBe("/assessments/latest");
  });

  it("asks for an Assessment by its id, or by one of its Workouts", () => {
    expect(assessmentResultsPath({ id: "x1" })).toBe("/assessments/x1");
    expect(assessmentResultsPath({ workoutId: "w1" })).toBe("/assessments/by-workout/w1");
  });
});
