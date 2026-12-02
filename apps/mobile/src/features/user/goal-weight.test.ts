import { describe, expect, it } from "vitest";
import { goalWeightAnswer, goalWeightValue } from "./goal-weight";

// The Goal Weight on Profile (spec #226 story 56), entered and shown in the user's unit
describe("goalWeightAnswer", () => {
  it("takes a Goal Weight in the user's unit as its exact kg, a comma as a decimal point", () => {
    // 165 × 0.45359237
    const answer = goalWeightAnswer("165", "lb");
    expect("kg" in answer && answer.kg).toBeCloseTo(74.84274105, 8);
    expect(goalWeightAnswer("72,5", "kg")).toEqual({ kg: 72.5 });
  });

  // 74.8427411 kg shows as 165 lb, so saving it unchanged keeps the stored kg
  it("keeps the stored kg when the answer is the one shown for it", () => {
    expect(goalWeightAnswer("165", "lb", 74.84)).toEqual({ kg: 74.84 });
  });

  it("says what's wrong with a blank or out-of-range answer", () => {
    expect(goalWeightAnswer(" ", "kg")).toEqual({ error: "Enter your Goal Weight" });
    expect(goalWeightAnswer("30", "kg")).toEqual({ error: "Must be 35 kg or more" });
    expect(goalWeightAnswer("600", "lb")).toEqual({ error: "Must be 551 lb or less" });
  });
});

describe("goalWeightValue", () => {
  it("shows it in the user's unit, or Not set", () => {
    expect(goalWeightValue(74.8427411, "lb")).toBe("165 lb");
    expect(goalWeightValue(72.5, "kg")).toBe("72.5 kg");
    expect(goalWeightValue(undefined, "kg")).toBe("Not set");
  });
});
