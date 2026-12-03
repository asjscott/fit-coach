import type { ActivityLevel, Goal } from "@fit/shared";
import { describe, expect, it } from "vitest";
import { activityLevelEstimate, dailyTargets, type TargetsProfile } from "./daily-targets";

const TODAY = "2026-11-18";

// 80 kg, 180 cm, 36 on TODAY: BMR 10 × 80 + 6.25 × 180 − 5 × 36 + 5 = 1,750 kcal
const MAN: TargetsProfile = { gender: "male", birthYear: 1990, heightCm: 180, goal: "recomp" };
// 60 kg, 165 cm, 31 on TODAY: BMR 10 × 60 + 6.25 × 165 − 5 × 31 − 161 = 1,315.25 kcal
const WOMAN: TargetsProfile = { gender: "female", birthYear: 1995, heightCm: 165, goal: "recomp" };

describe("dailyTargets", () => {
  // Worked by hand. Calories: maintenance × the Goal, to 10 kcal. Protein 2.0 g/kg (1.6 athletic), fat 0.8 g/kg,
  // carbs the rest ÷ 4, fibre 40 g per 1,000 kcal
  const worked: [string, TargetsProfile, number, ActivityLevel, Goal, Record<string, number>][] = [
    // 1,750 × 1.375 = 2,406.25 maintenance
    ["man", MAN, 80, "lightly_active", "lose_fat", { kcal: 1930, proteinG: 160, fatG: 64, carbsG: 179, fibreG: 77 }],
    ["man", MAN, 80, "lightly_active", "build_muscle", { kcal: 2650, proteinG: 160, carbsG: 359, fibreG: 106 }],
    ["man", MAN, 80, "lightly_active", "recomp", { kcal: 2410, proteinG: 160, carbsG: 299, fibreG: 96 }],
    ["man", MAN, 80, "lightly_active", "athletic", { kcal: 2410, proteinG: 128, carbsG: 331, fibreG: 96 }],
    // 1,315.25 × 1.2 = 1,578.3 maintenance
    ["woman", WOMAN, 60, "sedentary", "lose_fat", { kcal: 1260, proteinG: 120, fatG: 48, carbsG: 87, fibreG: 50 }],
    ["woman", WOMAN, 60, "sedentary", "build_muscle", { kcal: 1740, proteinG: 120, carbsG: 207, fibreG: 70 }],
    ["woman", WOMAN, 60, "sedentary", "recomp", { kcal: 1580, proteinG: 120, carbsG: 167, fibreG: 63 }],
    ["woman", WOMAN, 60, "sedentary", "athletic", { kcal: 1580, proteinG: 96, carbsG: 191, fibreG: 63 }],
  ];

  it.each(worked)("sets a %s at %s kg, %s, to %s", (_, profile, kg, activityLevel, goal, expected) => {
    expect(dailyTargets({ ...profile, goal, activityLevel }, kg, TODAY)).toMatchObject(expected);
  });

  // Maintenance for recomp: 1,750 × 1.2, 1.375, 1.55 and 1.725
  it.each([
    ["sedentary", 2100],
    ["lightly_active", 2410],
    ["active", 2710],
    ["very_active", 3020],
  ] as const)("multiplies the BMR by the Activity Level: %s gives %s kcal", (activityLevel, kcal) => {
    expect(dailyTargets({ ...MAN, activityLevel }, 80, TODAY).kcal).toBe(kcal);
  });

  it("counts a user with no Activity Level as lightly active", () => {
    expect(dailyTargets(MAN, 80, TODAY).kcal).toBe(2410);
  });

  it("takes the user's own fibre target over the rule", () => {
    expect(dailyTargets({ ...MAN, fibreTargetG: 30 }, 80, TODAY).fibreG).toBe(30);
  });

  // 35 ml/kg to the nearest 250 ml: 2,520 → 2,500, 2,625 → 2,750 (halves up), 2,800 → 2,750, 3,150 → 3,250
  it.each([
    [72, 2500],
    [75, 2750],
    [80, 2750],
    [90, 3250],
  ])("sets water at 35 ml/kg to the nearest 250 ml: %s kg gives %s ml", (kg, waterMl) => {
    expect(dailyTargets(MAN, kg, TODAY).waterMl).toBe(waterMl);
  });

  // 250 kg, 120 cm, 96: BMR 2,775, × 1.2 × 0.8 = 2,660 kcal, less than the 500 g of protein and 200 g of fat alone
  it("never sets carbs below 0", () => {
    const heavy: TargetsProfile = { gender: "male", birthYear: 1930, heightCm: 120, goal: "lose_fat" };

    expect(dailyTargets({ ...heavy, activityLevel: "sedentary" }, 250, TODAY)).toMatchObject({ kcal: 2660, carbsG: 0 });
  });

  // 37 in 2027: BMR 1,745, × 1.375 = 2,399.375
  it("counts the age from the birth year and today's year", () => {
    expect(dailyTargets(MAN, 80, "2027-01-01").kcal).toBe(2400);
  });

  // Spec #214 stories 29 and 30. From 2,600 kcal: × 0.8 = 2,080, × 1.1 = 2,860. Protein, fat and water as from the
  // estimate; carbs fill the rest and fibre stays 40 g per 1,000 kcal, so both follow the kcal
  it.each([
    ["lose_fat", { kcal: 2080, proteinG: 160, fatG: 64, carbsG: 216, fibreG: 83, waterMl: 2750 }],
    ["build_muscle", { kcal: 2860, proteinG: 160, fatG: 64, carbsG: 411, fibreG: 114, waterMl: 2750 }],
    ["recomp", { kcal: 2600, proteinG: 160, fatG: 64, carbsG: 346, fibreG: 104, waterMl: 2750 }],
    ["athletic", { kcal: 2600, proteinG: 128, fatG: 64, carbsG: 378, fibreG: 104, waterMl: 2750 }],
  ] as const)("applies %s's adjustment to a starting kcal in place of the estimate", (goal, expected) => {
    expect(dailyTargets({ ...MAN, goal, activityLevel: "sedentary" }, 80, TODAY, 2600)).toEqual(expected);
  });

  // Spec #226 story 50: an accepted calorie step changes the Goal's percentage of maintenance
  describe("with a calorie step", () => {
    const LOSING: TargetsProfile = { ...MAN, goal: "lose_fat", activityLevel: "lightly_active" };

    // 2,406.25 × 0.75 = 1,804.7 → 1,800; carbs (1,800 − 640 − 576) ÷ 4 = 146
    it("takes the stepped percentage in place of the Goal's on the estimate", () => {
      expect(dailyTargets({ ...LOSING, kcalPercent: 75 }, 80, TODAY)).toMatchObject({ kcal: 1800, carbsG: 146 });
    });

    // From 2,600 kcal: × 0.75 = 1,950
    it("takes the stepped percentage on Measured TDEE's starting kcal", () => {
      expect(dailyTargets({ ...LOSING, kcalPercent: 75 }, 80, TODAY, 2600).kcal).toBe(1950);
    });

    // Story 52: accepted today, it starts tomorrow; today keeps the percentage it had (the Goal's 80% when none)
    it("keeps the percentage before the step on days before it applies", () => {
      const stepped = { ...LOSING, kcalPercent: 70, kcalPercentFrom: "2026-11-19" };

      expect(dailyTargets(stepped, 80, TODAY, 2600).kcal).toBe(2080);
      expect(dailyTargets({ ...stepped, kcalPercentBefore: 75 }, 80, TODAY, 2600).kcal).toBe(1950);
      expect(dailyTargets(stepped, 80, "2026-11-19", 2600).kcal).toBe(1820);
    });
  });
});

// Spec #226 story 59: lose_fat's protein from a lower Goal Weight, 2.0 g/kg of it
describe("dailyTargets with a Goal Weight", () => {
  const LOSING: TargetsProfile = { ...MAN, goal: "lose_fat", activityLevel: "lightly_active" };

  // 2.0 × 70 = 140 g; carbs (1,930 − 560 − 576) ÷ 4 = 198.5 → 199. Fat, kcal and water stay on the 80 kg
  it("sets lose_fat's protein from a Goal Weight lower than the weight", () => {
    expect(dailyTargets({ ...LOSING, goalWeightKg: 70 }, 80, TODAY)).toEqual({
      kcal: 1930,
      proteinG: 140,
      fatG: 64,
      carbsG: 199,
      fibreG: 77,
      waterMl: 2750,
    });
  });

  it("keeps protein on the weight with a higher Goal Weight, or for other Goals", () => {
    expect(dailyTargets({ ...LOSING, goalWeightKg: 85 }, 80, TODAY).proteinG).toBe(160);
    expect(dailyTargets({ ...MAN, goal: "build_muscle", goalWeightKg: 70 }, 80, TODAY).proteinG).toBe(160);
    expect(dailyTargets({ ...MAN, goal: "recomp", goalWeightKg: 70 }, 80, TODAY).proteinG).toBe(160);
  });
});

describe("activityLevelEstimate", () => {
  // 1,750 × 1.375 = 2,406.25; 1,315.25 × 1.2 = 1,578.3
  it("is the BMR × the Activity Level, to the kcal", () => {
    expect(activityLevelEstimate({ ...MAN, activityLevel: "lightly_active" }, 80, TODAY)).toBe(2406);
    expect(activityLevelEstimate({ ...WOMAN, activityLevel: "sedentary" }, 60, TODAY)).toBe(1578);
  });
});
