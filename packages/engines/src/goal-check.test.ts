import { describe, expect, it } from "vitest";
import { BODY_FAT_STEADY, goalCheck, goalRate, measureChange, targetBand, WAIST_STEADY_CM } from "./goal-check";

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

  // A new account: its weeks before the first Weigh-in can't have one, so it isn't told to fill them
  it("counts the weeks with a Weigh-in so far when the first was under 3 weeks ago", () => {
    expect(goalRate([weighIn("2026-10-28", 80)], "2026-10-28")).toEqual({ weeksSoFar: 1 });
    expect(goalRate([weighIn("2026-10-21", 80), weighIn("2026-10-26", 80)], "2026-10-26")).toEqual({
      weeksSoFar: 2,
    });
  });

  it("names a missed week after the first Weigh-in, as for anyone", () => {
    // From 14 October, missing 19 October's week
    const weighIns = [weighIn("2026-10-14", 80), weighIn("2026-10-28", 79.5)];

    expect(goalRate(weighIns, "2026-10-28")).toEqual({ missingWeek: "2026-10-19" });
  });

  // Weigh-ins that stopped: an old window's gap isn't what to fix
  it("says when the last Weigh-in was once there's none this week or last", () => {
    const weighIns = [weighIn("2026-10-07", 80), weighIn("2026-10-28", 79.5)];

    expect(goalRate(weighIns, "2026-10-28", "2026-11-09")).toEqual({ noneSince: "2026-10-28" });
    expect(goalRate(wednesdays([80.6, 80.2, 79.8, 79.4]), "2026-10-28", "2026-11-09")).toEqual({
      noneSince: "2026-10-28",
    });
  });

  it("judges as before with a Weigh-in last week", () => {
    expect(goalRate(wednesdays([80.6, 80.2, 79.8, 79.4]), "2026-10-28", "2026-11-08")).toEqual({
      percentPerWeek: -0.5,
    });
  });

  it("needs only the last 3 weeks, Monday to Sunday", () => {
    // Monday 12 October and Sunday 25 October are each in their weeks; 5 October's week is not one of the 3
    const weighIns = [weighIn("2026-10-12", 80.4), weighIn("2026-10-25", 79.8), weighIn("2026-10-26", 79.8)];

    expect(goalRate(weighIns, "2026-10-26")).toHaveProperty("percentPerWeek");
  });
});

// The Target Rate on the weight chart (spec #226 story 11): from 4 weeks before the latest Weigh-in
describe("targetBand", () => {
  it("starts where the fitted line is 28 days before the latest Weigh-in, sloping at the Target Rate's ends", () => {
    // The line falls 0.4 kg a week through 80.6 on 7 October, so 81 on 30 September; 0.5 to 1% of 81 kg
    expect(targetBand(wednesdays([80.6, 80.2, 79.8, 79.4]), "2026-10-28", "lose_fat")).toEqual({
      from: "2026-09-30",
      kg: 81,
      kgPerWeek: { min: -0.81, max: -0.405 },
    });
  });

  it("starts on the line, not a Weigh-in's own weight, fitted only through the 28 days", () => {
    // 30 September's 90 is outside. Through 80.2, 80, 79.8 on 1, 8 and 15 October and 79.2 on the 28th: mean day 12 at
    // 79.8; Σxy −14.8, Σxx 398, so −0.03719 kg a day, 13 days before the mean at 80.283 on 30 September
    const weighIns = [
      weighIn("2026-09-30", 90),
      weighIn("2026-10-01", 80.2),
      weighIn("2026-10-08", 80),
      weighIn("2026-10-15", 79.8),
      weighIn("2026-10-28", 79.2),
    ];

    expect(targetBand(weighIns, "2026-10-28", "recomp")).toMatchObject({ from: "2026-09-30", kg: 80.283 });
  });

  it("starts 28 days back even when the Weigh-ins start later, and whether or not a week was missed", () => {
    // 0.8 kg down in 14 days from 80.2 on 14 October is 81 on 30 September; 0.1 to 0.5% of 81 kg
    const weighIns = [weighIn("2026-10-14", 80.2), weighIn("2026-10-28", 79.4)];

    expect(targetBand(weighIns, "2026-10-28", "build_muscle")).toEqual({
      from: "2026-09-30",
      kg: 81,
      kgPerWeek: { min: 0.081, max: 0.405 },
    });
  });

  it("has no band without 2 days' Weigh-ins in the 28 days", () => {
    expect(targetBand([weighIn("2026-09-30", 81), weighIn("2026-10-28", 79.4)], "2026-10-28", "lose_fat")).toBeNull();
  });
});

const reading = (date: string, value: number) => ({ date, value });

// A Waist or Body Fat change (spec #226 stories 24 and 25): a line fitted through the readings in the 28 days up to the
// latest Weigh-in, as its change over the 28 days
describe("measureChange", () => {
  it("is the fitted line's change over 28 days", () => {
    // 0.5 cm down in 14 days is 1 cm over 28
    expect(
      measureChange([reading("2026-10-07", 88), reading("2026-10-21", 87.5)], "2026-10-28", WAIST_STEADY_CM),
    ).toEqual({ direction: "down", change: -1 });
    // Days 0, 7, 21 at 88, 88, 87: mean day 9.33, mean 87.67; Σxy −11.67, Σxx 228.67, so −0.051 cm a day, −1.43 over 28
    expect(
      measureChange(
        [reading("2026-10-07", 88), reading("2026-10-14", 88), reading("2026-10-28", 87)],
        "2026-10-28",
        WAIST_STEADY_CM,
      ),
    ).toEqual({ direction: "down", change: -1.43 });
  });

  it("counts a Waist under 0.5 cm over the 28 days as steady", () => {
    const waist = (kg: number) =>
      measureChange([reading("2026-10-07", 88), reading("2026-10-21", kg)], "2026-10-28", WAIST_STEADY_CM);

    // 0.25 cm in 14 days is 0.5 over 28
    expect(waist(88.25)).toEqual({ direction: "up", change: 0.5 });
    expect(waist(88.24)).toEqual({ direction: "steady", change: 0.48 });
    expect(waist(87.76)).toEqual({ direction: "steady", change: -0.48 });
    expect(waist(87.75)).toEqual({ direction: "down", change: -0.5 });
  });

  it("counts Body Fat under 1 point over the 28 days as steady", () => {
    const bodyFat = (percent: number) =>
      measureChange([reading("2026-10-07", 20), reading("2026-10-21", percent)], "2026-10-28", BODY_FAT_STEADY);

    expect(bodyFat(20.5)).toEqual({ direction: "up", change: 1 });
    expect(bodyFat(20.49)).toEqual({ direction: "steady", change: 0.98 });
    expect(bodyFat(19.51)).toEqual({ direction: "steady", change: -0.98 });
    expect(bodyFat(19.5)).toEqual({ direction: "down", change: -1 });
  });

  it("needs 2 readings in the 28 days at least 14 days apart", () => {
    const change = (readings: { date: string; value: number }[]) =>
      measureChange(readings, "2026-10-28", WAIST_STEADY_CM);

    expect(change([reading("2026-10-28", 88)])).toBeNull();
    expect(change([reading("2026-10-15", 88), reading("2026-10-28", 86)])).toBeNull();
    // 30 September is 28 days before the 28th, outside them
    expect(change([reading("2026-09-30", 90), reading("2026-10-21", 88), reading("2026-10-28", 86)])).toBeNull();
    // Nor after the latest Weigh-in
    expect(change([reading("2026-10-14", 88), reading("2026-10-29", 86)])).toBeNull();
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
    expect(goalCheck({ goal: "recomp", rate: rate(0.1) })).toMatchObject({
      wording: expect.stringMatching(/^On track: weight steady/),
    });
    expect(goalCheck({ goal: "recomp", rate: rate(0.4) })).toMatchObject({
      wording: "Going the wrong way: gaining 0.4% a week",
      targetRate: { min: -0.25, max: 0.25 },
    });
    expect(goalCheck({ goal: "athletic", rate: rate(-0.35) })).toMatchObject({
      wording: "Going the wrong way: losing 0.35% a week",
    });
  });

  // Spec #226 stories 29 and 30: lose_fat and build_muscle on weight alone, build_muscle with strength beside it
  describe("with Waist, Body Fat and strength", () => {
    const up = (change: number) => ({ direction: "up" as const, change });
    const down = (change: number) => ({ direction: "down" as const, change });
    const steady = (change: number) => ({ direction: "steady" as const, change });
    const strength = (upCount: number, downCount: number, compared: number) => ({
      up: upCount,
      down: downCount,
      compared,
    });

    it("judges lose_fat on weight alone, Body Fat going up or not, and gives none of the signals", () => {
      const check = goalCheck({
        goal: "lose_fat",
        rate: rate(-0.7),
        waist: up(2),
        bodyFat: up(1.5),
        strength: strength(1, 4, 5),
      });

      expect(check).toEqual({
        state: "verdict",
        verdict: "on_track",
        wording: "On track",
        percentPerWeek: -0.7,
        targetRate: { min: -1, max: -0.5 },
      });
    });

    it("judges build_muscle on weight alone, with the strength signal beside the verdict", () => {
      expect(goalCheck({ goal: "build_muscle", rate: rate(0.3), bodyFat: up(2), strength: strength(7, 1, 9) })).toEqual(
        {
          state: "verdict",
          verdict: "on_track",
          wording: "On track: +0.3% a week, 7 of 9 Exercises up, 1 down",
          percentPerWeek: 0.3,
          targetRate: { min: 0.1, max: 0.5 },
          strength: { up: 7, down: 1, compared: 9 },
        },
      );
      expect(goalCheck({ goal: "build_muscle", rate: rate(0.05), strength: strength(2, 0, 4) })).toMatchObject({
        verdict: "slower",
        wording: "Slower than planned: +0.05% a week, 2 of 4 Exercises up",
      });
      // Nothing compared, nothing to say
      expect(goalCheck({ goal: "build_muscle", rate: rate(0.3), strength: strength(0, 0, 0) })).toEqual(
        expect.not.objectContaining({ strength: expect.anything() }),
      );
      expect(goalCheck({ goal: "build_muscle", rate: rate(0.3), strength: strength(0, 0, 0) })).toMatchObject({
        wording: "On track",
      });
    });

    // Spec #226 story 31
    it("has recomp on track with weight steady and neither Waist nor Body Fat going up, naming what improved", () => {
      expect(
        goalCheck({
          goal: "recomp",
          rate: rate(0.1),
          waist: down(-1.5),
          bodyFat: down(-1.2),
          strength: strength(3, 2, 6),
        }),
      ).toEqual({
        state: "verdict",
        verdict: "on_track",
        wording: "On track: weight steady, Waist down 1.5 cm, Body Fat down 1.2%, 3 of 6 Exercises up, 2 down",
        percentPerWeek: 0.1,
        targetRate: { min: -0.25, max: 0.25 },
        waist: { direction: "down", change: -1.5 },
        bodyFat: { direction: "down", change: -1.2 },
        strength: { up: 3, down: 2, compared: 6 },
      });
      // Steady isn't named; strength that didn't go up more than down didn't improve
      expect(
        goalCheck({
          goal: "recomp",
          rate: rate(0),
          waist: down(-0.8),
          bodyFat: steady(0.4),
          strength: strength(1, 1, 4),
        }),
      ).toMatchObject({ verdict: "on_track", wording: "On track: weight steady, Waist down 0.8 cm" });
    });

    it("writes the Waist in inches with lb", () => {
      // 2.54 cm is 1 in
      expect(goalCheck({ goal: "recomp", rate: rate(0), waist: down(-2.54), unit: "lb" })).toMatchObject({
        wording: "On track: weight steady, Waist down 1 in",
      });
    });

    it("says what isn't moving yet when nothing has improved", () => {
      expect(
        goalCheck({ goal: "recomp", rate: rate(0.2), waist: steady(0.3), strength: strength(1, 2, 5) }),
      ).toMatchObject({ verdict: "on_track", wording: "On track: weight steady, Waist and strength not moving yet" });
      expect(goalCheck({ goal: "recomp", rate: rate(0.2), bodyFat: steady(-0.5) })).toMatchObject({
        wording: "On track: weight steady, Body Fat not moving yet",
      });
      // With no readings or Workouts to compare, what to watch
      expect(goalCheck({ goal: "recomp", rate: rate(0.2), waist: null, bodyFat: null })).toMatchObject({
        wording: "On track: weight steady, Waist and strength not moving yet",
      });
    });

    // Spec #226 story 32
    it("has recomp going the wrong way when Waist or Body Fat goes up with weight steady", () => {
      expect(goalCheck({ goal: "recomp", rate: rate(-0.1), waist: up(1), bodyFat: steady(0.2) })).toMatchObject({
        verdict: "wrong_way",
        wording: "Going the wrong way: weight steady, but Waist up 1 cm",
        waist: { direction: "up", change: 1 },
      });
      expect(
        goalCheck({ goal: "recomp", rate: rate(-0.1), bodyFat: up(1.25), strength: strength(5, 0, 5) }),
      ).toMatchObject({
        verdict: "wrong_way",
        wording: "Going the wrong way: weight steady, but Body Fat up 1.3%",
      });
      expect(goalCheck({ goal: "recomp", rate: rate(0), waist: up(1.2), bodyFat: up(1.1) })).toMatchObject({
        verdict: "wrong_way",
        wording: "Going the wrong way: weight steady, but Waist up 1.2 cm and Body Fat up 1.1%",
      });
    });

    it("has weight out of the band the wrong way whatever Waist and Body Fat do", () => {
      expect(goalCheck({ goal: "recomp", rate: rate(0.4), waist: down(-2), bodyFat: down(-1.5) })).toMatchObject({
        verdict: "wrong_way",
        wording: "Going the wrong way: gaining 0.4% a week",
      });
    });

    // Spec #226 story 33
    it("doesn't count Waist and Body Fat disagreeing as the wrong way, and names both", () => {
      expect(goalCheck({ goal: "recomp", rate: rate(0), waist: up(1), bodyFat: down(-1.5) })).toMatchObject({
        verdict: "on_track",
        wording: "On track: weight steady, Waist up 1 cm, Body Fat down 1.5%",
      });
      expect(goalCheck({ goal: "athletic", rate: rate(0), waist: down(-0.6), bodyFat: up(1) })).toMatchObject({
        verdict: "on_track",
        wording: "On track: weight steady, Waist down 0.6 cm, Body Fat up 1%",
      });
    });

    // Spec #226 story 34
    it("leads athletic's wording with strength", () => {
      expect(
        goalCheck({ goal: "athletic", rate: rate(0.1), waist: steady(0), strength: strength(7, 0, 9) }),
      ).toMatchObject({ verdict: "on_track", wording: "On track: 7 of 9 Exercises up, weight steady" });
      expect(
        goalCheck({ goal: "athletic", rate: rate(0.1), waist: down(-1), strength: strength(7, 1, 9) }),
      ).toMatchObject({
        wording: "On track: 7 of 9 Exercises up, 1 down, weight steady, Waist down 1 cm",
      });
      expect(
        goalCheck({ goal: "athletic", rate: rate(0.1), waist: steady(0.2), strength: strength(0, 0, 3) }),
      ).toMatchObject({
        wording: "On track: weight steady, strength and Waist not moving yet",
      });
      expect(
        goalCheck({ goal: "athletic", rate: rate(0.1), waist: up(0.9), strength: strength(4, 0, 4) }),
      ).toMatchObject({
        verdict: "wrong_way",
        wording: "Going the wrong way: weight steady, but Waist up 0.9 cm",
      });
    });
  });

  // Spec #226 story 58: the weeks to the Goal Weight at the rate, from the latest week's average weight
  describe("with a Goal Weight", () => {
    // 165 lb
    const LB_165 = 74.8427411;

    // 80 kg × 0.7% = 0.56 kg a week; 5.157 kg ÷ 0.56 = 9.2 weeks
    it("says roughly how many weeks away it is, in the user's unit", () => {
      expect(
        goalCheck({ goal: "lose_fat", rate: rate(-0.7), goalWeightKg: LB_165, latestAverageKg: 80, unit: "lb" }),
      ).toMatchObject({ goalWeight: { kg: LB_165, weeks: 9, line: "About 9 weeks to 165 lb at this rate" } });
    });

    // 80 kg × 0.3% = 0.24 kg a week; 5 ÷ 0.24 = 20.8 weeks. At +0.1%, 0.08 kg a week: 62.5 weeks, rounded up
    it("counts up to a build_muscle Goal Weight, from a rate of 0.1% a week", () => {
      const building = { goal: "build_muscle" as const, goalWeightKg: 85, latestAverageKg: 80 };
      expect(goalCheck({ ...building, rate: rate(0.3) })).toMatchObject({
        goalWeight: { kg: 85, weeks: 21, line: "About 21 weeks to 85 kg at this rate" },
      });
      expect(goalCheck({ ...building, rate: rate(0.1) })).toMatchObject({ goalWeight: { weeks: 63 } });
    });

    // 0.5 kg ÷ 0.56 = 0.9 weeks
    it("says a week in the singular", () => {
      expect(goalCheck({ goal: "lose_fat", rate: rate(-0.7), goalWeightKg: 79.5, latestAverageKg: 80 })).toMatchObject({
        goalWeight: { weeks: 1, line: "About 1 week to 79.5 kg at this rate" },
      });
    });

    it("says nothing going the wrong way, under 0.1% a week, or past it already", () => {
      const losing = { goal: "lose_fat" as const, goalWeightKg: 75, latestAverageKg: 80 };
      expect(goalCheck({ ...losing, rate: rate(0.2) })).not.toHaveProperty("goalWeight");
      expect(goalCheck({ ...losing, rate: rate(-0.09) })).not.toHaveProperty("goalWeight");
      expect(goalCheck({ ...losing, rate: rate(0) })).not.toHaveProperty("goalWeight");
      expect(goalCheck({ ...losing, latestAverageKg: 74, rate: rate(-0.7) })).not.toHaveProperty("goalWeight");
      expect(
        goalCheck({ goal: "build_muscle", rate: rate(-0.2), goalWeightKg: 85, latestAverageKg: 80 }),
      ).not.toHaveProperty("goalWeight");
    });

    // Going the wrong way says nothing even heading towards a Goal Weight on the far side
    it("says nothing going the wrong way towards a Goal Weight past the latest average", () => {
      expect(
        goalCheck({ goal: "lose_fat", rate: rate(0.4), goalWeightKg: 82, latestAverageKg: 80 }),
      ).not.toHaveProperty("goalWeight");
      expect(
        goalCheck({ goal: "build_muscle", rate: rate(-0.4), goalWeightKg: 78, latestAverageKg: 80 }),
      ).not.toHaveProperty("goalWeight");
    });

    // Story 57: only lose_fat and build_muscle have one
    it("says nothing for recomp and athletic", () => {
      for (const goal of ["recomp", "athletic"] as const) {
        expect(goalCheck({ goal, rate: rate(-0.2), goalWeightKg: 75, latestAverageKg: 80 })).not.toHaveProperty(
          "goalWeight",
        );
      }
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

  it("counts a new account's weeks so far in place of a verdict", () => {
    expect(goalCheck({ goal: "lose_fat", rate: { weeksSoFar: 1 } })).toEqual({
      state: "missing_week",
      wording: "Weigh in each week for 3 weeks to see if you're on track (1 of 3 so far)",
      targetRate: { min: -1, max: -0.5 },
    });
  });

  it("says when Weigh-ins stopped in place of a verdict", () => {
    expect(goalCheck({ goal: "lose_fat", rate: { noneSince: "2026-10-26" } })).toEqual({
      state: "missing_week",
      wording: "No Weigh-in since 26 Oct: weigh in every week to see if you're on track",
      targetRate: { min: -1, max: -0.5 },
    });
  });
});
