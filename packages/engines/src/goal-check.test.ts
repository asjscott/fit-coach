import { describe, expect, it } from "vitest";
import { goalCheck, goalRate, targetBand } from "./goal-check";

const weighIn = (date: string, kg: number) => ({ date, kg });

// Wednesdays 7 to 28 October 2026, one in each of the last 4 weeks up to the latest
const wednesdays = (kgs: number[]) =>
  ["2026-10-07", "2026-10-14", "2026-10-21", "2026-10-28"].map((date, i) => weighIn(date, kgs[i]!));

// The user's rate (spec #226 stories 20 to 23): a line fitted through every Weigh-in in the 28 days up to the latest,
// as % of their mean weight a week
describe("goalRate", () => {
  it("is the fitted line's slope a week as a percentage of the mean weight, losing", () => {
    // 0.4 kg a week down from a mean of 80 kg
    expect(goalRate(wednesdays([80.6, 80.2, 79.8, 79.4]), "2026-10-28")).toEqual({ percentPerWeek: -0.5 });
  });

  it("and gaining", () => {
    // 0.2 kg a week up from a mean of 80 kg
    expect(goalRate(wednesdays([79.7, 79.9, 80.1, 80.3]), "2026-10-28")).toEqual({ percentPerWeek: 0.25 });
  });

  it("is moved less by one light morning than a first-to-last change would be", () => {
    // First to last is 1.2 kg in 3 weeks, −0.50% a week of the mean 79.7. The fit: x from the mean −10.5, −3.5, 3.5,
    // 10.5 days, y 0.3, 0.3, 0.3, −0.9 kg; Σxy −12.6, Σxx 245, so −0.0514 kg a day, −0.36 kg a week, −0.45% of 79.7
    expect(goalRate(wednesdays([80, 80, 80, 78.8]), "2026-10-28")).toEqual({ percentPerWeek: -0.45 });
  });

  it("leaves out Weigh-ins more than 28 days before the latest", () => {
    // 30 September is 28 days before 28 October; 1 October is the first of the 28 days
    const weighIns = [weighIn("2026-09-30", 90), ...wednesdays([80.6, 80.2, 79.8, 79.4])];

    expect(goalRate(weighIns, "2026-10-28")).toEqual({ percentPerWeek: -0.5 });
  });

  it("counts several Weigh-ins a week each", () => {
    // Days 0, 7, 14, 19, 21 at 80.6, 80.2, 79.8, 79.4, 79.4: mean x 12.2, mean y 79.88; Σxy −18.08, Σxx 302.8,
    // −0.0597 kg a day, −0.418 kg a week, −0.52% of 79.88
    const weighIns = [
      ...wednesdays([80.6, 80.2, 79.8, 79.4]).slice(0, 3),
      weighIn("2026-10-26", 79.4),
      weighIn("2026-10-28", 79.4),
    ];

    expect(goalRate(weighIns, "2026-10-28")).toEqual({ percentPerWeek: -0.52 });
  });

  it("names the earliest of the last 3 weeks with no Weigh-in", () => {
    // The weeks of 12, 19 and 26 October; 12 and 19 October's have none
    const weighIns = [weighIn("2026-10-07", 80), weighIn("2026-10-28", 79.5)];

    expect(goalRate(weighIns, "2026-10-28")).toEqual({ missingWeek: "2026-10-12" });
    expect(goalRate([...weighIns, weighIn("2026-10-18", 79.8)], "2026-10-28")).toEqual({ missingWeek: "2026-10-19" });
  });

  it("needs only the last 3 weeks, Monday to Sunday", () => {
    // Monday 12 October and Sunday 25 October are each in their weeks; 5 October's week is not one of the 3
    const weighIns = [weighIn("2026-10-12", 80.4), weighIn("2026-10-25", 79.8), weighIn("2026-10-26", 79.8)];

    expect(goalRate(weighIns, "2026-10-26")).toHaveProperty("percentPerWeek");
  });
});

// The Target Rate on the weight chart (spec #226 story 11): from 4 weeks before the latest Weigh-in
describe("targetBand", () => {
  it("starts where the fitted line is on the first Weigh-in of the 28 days, sloping at the Target Rate's ends", () => {
    // The line falls 0.4 kg a week through 80.6 on 7 October; 0.5 to 1% of 80.6 kg
    expect(targetBand(wednesdays([80.6, 80.2, 79.8, 79.4]), "2026-10-28", "lose_fat")).toEqual({
      from: "2026-10-07",
      kg: 80.6,
      kgPerWeek: { min: -0.806, max: -0.403 },
    });
  });

  it("starts on the line, not the first Weigh-in's own weight, and never before the 28 days", () => {
    // 30 September is outside. Through 80.2, 80, 79.8 on 1, 8 and 15 October and 79.2 on the 28th: mean day 12 at 79.8;
    // Σxy −14.8, Σxx 398, so −0.03719 kg a day, at 80.246 on 1 October
    const weighIns = [
      weighIn("2026-09-30", 90),
      weighIn("2026-10-01", 80.2),
      weighIn("2026-10-08", 80),
      weighIn("2026-10-15", 79.8),
      weighIn("2026-10-28", 79.2),
    ];

    expect(targetBand(weighIns, "2026-10-28", "recomp")).toMatchObject({ from: "2026-10-01", kg: 80.246 });
  });

  it("is drawn whether or not a week was missed", () => {
    const weighIns = [weighIn("2026-10-14", 80.2), weighIn("2026-10-28", 79.4)];

    expect(targetBand(weighIns, "2026-10-28", "build_muscle")).toEqual({
      from: "2026-10-14",
      kg: 80.2,
      kgPerWeek: { min: 0.08, max: 0.401 },
    });
  });

  it("has no band without 2 days' Weigh-ins in the 28 days", () => {
    expect(targetBand([weighIn("2026-09-30", 81), weighIn("2026-10-28", 79.4)], "2026-10-28", "lose_fat")).toBeNull();
  });
});

const rate = (percentPerWeek: number) => ({ percentPerWeek });
const verdictOf = (goal: Parameters<typeof goalCheck>[0]["goal"], percentPerWeek: number) => {
  const check = goalCheck({ goal, rate: rate(percentPerWeek) });
  return check.state === "verdict" ? check.verdict : check.state;
};

// The verdict on the weight rate (spec #226 stories 17 and 26 to 28): each Goal's Target Rate, edges included
describe("goalCheck", () => {
  it("judges lose_fat against −0.5 to −1.0% a week, with gaining beyond the flat band the wrong way", () => {
    expect(verdictOf("lose_fat", -0.5)).toBe("on_track");
    expect(verdictOf("lose_fat", -1)).toBe("on_track");
    expect(verdictOf("lose_fat", -1.01)).toBe("faster");
    expect(verdictOf("lose_fat", -0.49)).toBe("slower");
    // Holding steady is slower, gaining within the flat band too
    expect(verdictOf("lose_fat", 0)).toBe("slower");
    expect(verdictOf("lose_fat", 0.25)).toBe("slower");
    expect(verdictOf("lose_fat", 0.26)).toBe("wrong_way");
  });

  it("judges build_muscle against +0.1 to +0.5% a week, with losing beyond the flat band the wrong way", () => {
    expect(verdictOf("build_muscle", 0.1)).toBe("on_track");
    expect(verdictOf("build_muscle", 0.5)).toBe("on_track");
    expect(verdictOf("build_muscle", 0.51)).toBe("faster");
    expect(verdictOf("build_muscle", 0.09)).toBe("slower");
    expect(verdictOf("build_muscle", -0.25)).toBe("slower");
    expect(verdictOf("build_muscle", -0.26)).toBe("wrong_way");
  });

  it("judges recomp and athletic within ±0.25% a week, either way out the wrong way", () => {
    for (const goal of ["recomp", "athletic"] as const) {
      expect(verdictOf(goal, 0.25)).toBe("on_track");
      expect(verdictOf(goal, -0.25)).toBe("on_track");
      expect(verdictOf(goal, 0.26)).toBe("wrong_way");
      expect(verdictOf(goal, -0.26)).toBe("wrong_way");
    }
  });

  it("answers the verdict's wording, the rate and the Target Rate", () => {
    expect(goalCheck({ goal: "lose_fat", rate: rate(-0.7) })).toEqual({
      state: "verdict",
      verdict: "on_track",
      wording: "On track",
      percentPerWeek: -0.7,
      targetRate: { min: -1, max: -0.5 },
    });
    expect(goalCheck({ goal: "lose_fat", rate: rate(-0.3) })).toMatchObject({ wording: "Slower than planned" });
    expect(goalCheck({ goal: "build_muscle", rate: rate(0.7) })).toMatchObject({ wording: "Faster than planned" });
    expect(goalCheck({ goal: "build_muscle", rate: rate(-0.4) })).toMatchObject({ wording: "Going the wrong way" });
  });

  // Spec #226 story 32: the direction with the verdict
  it("says which way recomp and athletic are going, and that weight is steady when it is", () => {
    expect(goalCheck({ goal: "recomp", rate: rate(0.1) })).toMatchObject({ wording: "On track: weight steady" });
    expect(goalCheck({ goal: "recomp", rate: rate(0.4) })).toMatchObject({
      wording: "Going the wrong way: gaining 0.4% a week",
      targetRate: { min: -0.25, max: 0.25 },
    });
    expect(goalCheck({ goal: "athletic", rate: rate(-0.35) })).toMatchObject({
      wording: "Going the wrong way: losing 0.35% a week",
    });
  });

  // Spec #226 story 22
  it("names the week with no Weigh-in in place of a verdict", () => {
    expect(goalCheck({ goal: "lose_fat", rate: { missingWeek: "2026-11-16" } })).toEqual({
      state: "missing_week",
      week: "2026-11-16",
      wording: "Weigh in every week to see if you're on track: none in the week of 16 Nov",
      targetRate: { min: -1, max: -0.5 },
    });
  });
});
