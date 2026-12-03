import { describe, expect, it } from "vitest";
import { calorieStepLine } from "./calorie-step";

// The calorie step on Profile (spec #226 story 53)
describe("the calorie step on Profile", () => {
  it("says the kcal's percentage of maintenance, and the Goal's own it moved from", () => {
    expect(calorieStepLine({ goal: "lose_fat", kcalPercent: 75 })).toBe("75% of maintenance, from 80%");
    expect(calorieStepLine({ goal: "build_muscle", kcalPercent: 115 })).toBe("115% of maintenance, from 110%");
  });

  it("is absent without a step", () => {
    expect(calorieStepLine({ goal: "recomp" })).toBeNull();
    expect(calorieStepLine({})).toBeNull();
  });
});
