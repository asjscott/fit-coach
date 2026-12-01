import type { WeighIn } from "@fit/shared";
import { describe, expect, it } from "vitest";
import { dayAfter } from "./local-dates";
import { type FoodDay, measuredTdee, stepStartingKcal } from "./measured-tdee";

// The days from `from` up to but not including `to`, each with this kcal logged
function eating(from: string, to: string, kcal: number): FoodDay[] {
  const days: FoodDay[] = [];
  for (let date = from; date < to; date = dayAfter(date)) days.push({ date, kcal });
  return days;
}

const weighIns = (...pairs: [string, number][]): WeighIn[] => pairs.map(([date, kg]) => ({ date, kg }));

// Four Mondays, 21 days from the first to the last
const FOUR_WEEKS = weighIns(["2026-11-02", 80], ["2026-11-09", 79.6], ["2026-11-16", 79.3], ["2026-11-23", 79]);

describe("measuredTdee", () => {
  // Spec #214 story 20. 1 kg lost over 21 days: 2,100 + 1 × 7,700 ÷ 21 = 2,100 + 366.67 = 2,466.67
  it("adds the weight lost × 7,700 kcal/kg ÷ the days to the average daily kcal logged", () => {
    const foodDays = eating("2026-11-02", "2026-11-23", 2100);

    expect(measuredTdee({ weighIns: FOUR_WEEKS, foodDays, estimateKcal: 2406 })).toEqual({ kind: "value", kcal: 2467 });
  });

  // 0.6 kg gained over 21 days, eating 2,900 on 18 days and 2,600 on 3: average 2,857.14 − 0.6 × 7,700 ÷ 21 (220)
  it("takes off the weight gained, averaging only the days with a Food Entry", () => {
    const gaining = weighIns(["2026-11-02", 80], ["2026-11-09", 80.1], ["2026-11-16", 80.4], ["2026-11-23", 80.6]);
    const foodDays = [...eating("2026-11-02", "2026-11-20", 2900), ...eating("2026-11-20", "2026-11-23", 2600)];

    expect(measuredTdee({ weighIns: gaining, foodDays, estimateKcal: 2650 })).toEqual({ kind: "value", kcal: 2637 });
  });

  // Spec #214 story 23: 18 of 21 days logged at 2,000, the 3 others not at all, rather than as eating nothing
  it("counts only days with a Food Entry towards the intake", () => {
    const foodDays = eating("2026-11-05", "2026-11-23", 2000);

    expect(measuredTdee({ weighIns: FOUR_WEEKS, foodDays, estimateKcal: 2406 })).toEqual({ kind: "value", kcal: 2367 });
  });

  // The window runs from the first Weigh-in's day up to the last's: food on the last Weigh-in's day or after it isn't
  // in the weight change measured
  it("leaves out food logged outside the window", () => {
    const foodDays = [
      ...eating("2026-10-20", "2026-11-02", 4000),
      ...eating("2026-11-02", "2026-11-23", 2100),
      ...eating("2026-11-23", "2026-11-30", 4000),
    ];

    expect(measuredTdee({ weighIns: FOUR_WEEKS, foodDays, estimateKcal: 2406 })).toEqual({ kind: "value", kcal: 2467 });
  });

  // Spec #214 story 22
  it("needs 4 Weigh-ins, saying how many so far", () => {
    const three = FOUR_WEEKS.slice(1);
    const foodDays = eating("2026-11-02", "2026-11-23", 2100);

    expect(measuredTdee({ weighIns: three, foodDays, estimateKcal: 2406 })).toEqual({
      kind: "not_enough_weigh_ins",
      weighIns: 3,
      needed: 4,
    });
    expect(measuredTdee({ weighIns: [], foodDays: [], estimateKcal: 2406 })).toMatchObject({ weighIns: 0 });
  });

  it("needs the 4 Weigh-ins to span 3 weeks", () => {
    const twentyDays = weighIns(["2026-11-03", 80], ["2026-11-09", 79.6], ["2026-11-16", 79.3], ["2026-11-23", 79]);
    const foodDays = eating("2026-11-03", "2026-11-23", 2100);

    expect(measuredTdee({ weighIns: twentyDays, foodDays, estimateKcal: 2406 })).toEqual({
      kind: "under_3_weeks",
      days: 20,
    });
  });

  // Spec #214 story 24. A 25-day window: 20 days is exactly 80%, 19 just under. No weight change, so the average
  describe("needs a Food Entry on 80% of the window's days", () => {
    const window = weighIns(["2026-11-01", 80], ["2026-11-08", 80], ["2026-11-15", 80], ["2026-11-26", 80]);

    it("uses exactly 80%", () => {
      const foodDays = eating("2026-11-06", "2026-11-26", 2300);

      expect(measuredTdee({ weighIns: window, foodDays, estimateKcal: 2406 })).toEqual({ kind: "value", kcal: 2300 });
    });

    it("doesn't use just under", () => {
      const foodDays = eating("2026-11-07", "2026-11-26", 2300);

      expect(measuredTdee({ weighIns: window, foodDays, estimateKcal: 2406 })).toEqual({
        kind: "under_80_percent_logged",
        loggedDays: 19,
        days: 25,
      });
    });
  });

  // Spec #214 story 25. No weight change, so Measured TDEE is the average logged. ±25% of 2,000 is 1,500 to 2,500
  describe("is ignored beyond 25% of the Activity Level's estimate", () => {
    const steady = weighIns(["2026-11-02", 80], ["2026-11-09", 80], ["2026-11-16", 80], ["2026-11-23", 80]);
    const eatingFor = (kcal: number) => eating("2026-11-02", "2026-11-23", kcal);

    it.each([2500, 1500])("uses %s kcal, on the edge", (kcal) => {
      expect(measuredTdee({ weighIns: steady, foodDays: eatingFor(kcal), estimateKcal: 2000 })).toEqual({
        kind: "value",
        kcal,
      });
    });

    it.each([2510, 1490])("ignores %s kcal, saying what it would have been", (kcal) => {
      expect(measuredTdee({ weighIns: steady, foodDays: eatingFor(kcal), estimateKcal: 2000 })).toEqual({
        kind: "outside_guard",
        kcal,
        estimateKcal: 2000,
      });
    });
  });

  // Spec #214 story 21. A 9th, older Weigh-in 10 kg heavier would add 10 × 7,700 ÷ 56 = 1,375 kcal a day if it counted
  it("uses only the last 8 Weigh-ins", () => {
    const nine = weighIns(
      ["2026-09-28", 90],
      ["2026-10-05", 80],
      ["2026-10-12", 80],
      ["2026-10-19", 80],
      ["2026-10-26", 80],
      ["2026-11-02", 80],
      ["2026-11-09", 80],
      ["2026-11-16", 80],
      ["2026-11-23", 80],
    );
    const foodDays = eating("2026-09-28", "2026-11-23", 2200);

    // In any order
    expect(measuredTdee({ weighIns: nine.reverse(), foodDays, estimateKcal: 2406 })).toEqual({
      kind: "value",
      kcal: 2200,
    });
  });
});

// Spec #214 stories 32 and 33
describe("stepStartingKcal", () => {
  it.each([
    ["up", 2400, 2700, 2550],
    ["down", 2400, 2000, 2250],
    ["onto a higher target within 150", 2400, 2550, 2550],
    ["onto a lower target within 150", 2400, 2290, 2290],
    ["nowhere when it's there", 2400, 2400, 2400],
  ])("moves at most 150 kcal a week: %s", (_, from, to, next) => {
    expect(stepStartingKcal(from, to)).toBe(next);
  });
});
