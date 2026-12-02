import { describe, expect, it } from "vitest";
import { targetRateLine } from "./target-rate";

// The Target Rate on Profile, under the Goal, in the user's unit (spec #226 story 18)
describe("the Target Rate on Profile", () => {
  it("says the Goal's weekly change as a percentage and in the user's unit at their weight", () => {
    // 0.5% and 1% of 80 kg are 0.4 and 0.8 kg, 0.88 and 1.76 lb
    expect(targetRateLine("lose_fat", 80, "lb")).toBe("Lose 0.5–1% a week: 0.9–1.8 lb at your weight");
    expect(targetRateLine("lose_fat", 80, "kg")).toBe("Lose 0.5–1% a week: 0.4–0.8 kg at your weight");
    // 0.1% and 0.5% of 80 kg are 0.08 and 0.4 kg, 0.18 and 0.88 lb
    expect(targetRateLine("build_muscle", 80, "lb")).toBe("Gain 0.1–0.5% a week: 0.2–0.9 lb at your weight");
  });

  it("says recomp and athletic hold steady within the band", () => {
    // 0.25% of 80 kg is 0.2 kg, 0.44 lb
    expect(targetRateLine("recomp", 80, "lb")).toBe("Hold steady within ±0.25% a week: ±0.4 lb at your weight");
    expect(targetRateLine("athletic", 80, "kg")).toBe("Hold steady within ±0.25% a week: ±0.2 kg at your weight");
  });
});
