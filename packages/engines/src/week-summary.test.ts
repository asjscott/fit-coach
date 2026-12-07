import type { Goal, MeasuredTdee, NutritionWeek } from "@fit/shared";
import { describe, expect, it } from "vitest";
import { mondayOfDate } from "./local-dates";
import { type GoalChange, latestWeekSummaryMonday, weekGoal, weekSummary, type WeekSummaryInput } from "./week-summary";

// Denver is UTC−7 in November 2026, while the tests run on Los Angeles time: the user's timeZone decides
const timeZone = "America/Denver";

describe("latestWeekSummaryMonday", () => {
  it("is the week before until 6 pm on Sunday in the user's timezone, then the week ending", () => {
    // Sunday 29 November at 5:59 pm and 6 pm in Denver
    expect(latestWeekSummaryMonday(new Date("2026-11-30T00:59:00Z"), timeZone)).toBe("2026-11-16");
    expect(latestWeekSummaryMonday(new Date("2026-11-30T01:00:00Z"), timeZone)).toBe("2026-11-23");
    // Monday 30 November just after midnight
    expect(latestWeekSummaryMonday(new Date("2026-11-30T07:30:00Z"), timeZone)).toBe("2026-11-23");
  });
});

describe("weekGoal", () => {
  // The week of 23 November is due at 6 pm on Sunday 29 November in Denver, 1 am on the 30th UTC
  const changes = [
    { at: new Date("2026-11-25T12:00:00Z"), from: "lose_fat" as const },
    { at: new Date("2026-11-30T01:00:01Z"), from: "build_muscle" as const },
    { at: new Date("2026-12-03T12:00:00Z"), from: "recomp" as const },
  ];

  it("is the Goal the first change after the week was due replaced", () => {
    expect(weekGoal("athletic", changes, "2026-11-23", timeZone)).toBe("build_muscle");
    expect(weekGoal("athletic", changes.slice(1).reverse(), "2026-11-23", timeZone)).toBe("build_muscle");
  });

  it("takes a change made up to 6 pm on its Sunday, and is the current Goal with no change since", () => {
    const atDue = [{ at: new Date("2026-11-30T01:00:00Z"), from: "lose_fat" as const }];
    expect(weekGoal("recomp", atDue, "2026-11-23", timeZone)).toBe("recomp");
    expect(weekGoal("athletic", changes, "2026-11-30", timeZone)).toBe("athletic");
    expect(weekGoal("athletic", [], "2026-11-23", timeZone)).toBe("athletic");
  });
});

const days = (logged: Record<string, [number, number, number]> = {}): NutritionWeek["days"] =>
  ["23", "24", "25", "26", "27", "28", "29"].map((day) => {
    const date = `2026-11-${day}`;
    const [kcal, proteinG, targetKcal] = logged[date] ?? [0, 0, 2700];
    return { date, totals: { kcal, proteinG }, targets: { kcal: targetKcal, proteinG: 160 }, logged: !!logged[date] };
  });

const input = (parts: Partial<WeekSummaryInput> = {}): WeekSummaryInput => ({
  monday: "2026-11-23",
  onboardedAt: new Date("2026-10-01T12:00:00Z"),
  timeZone,
  daysPerWeek: 3,
  goal: "build_muscle",
  unit: "kg",
  workouts: [],
  activities: [],
  food: { today: "2026-11-30", firstLoggedDate: null, days: days() },
  latestAssessment: null,
  weighIn: null,
  checkIns: [],
  checkInsBefore: [],
  targets: { week: null, before: null },
  weighIns: [],
  advice: { foodBefore: [], answered: [] },
  ...parts,
});

// Spec #226 stories 38 and 39
describe("weekSummary, the Goal Check", () => {
  // Weigh-ins a week apart, kg by date
  const weighIns = (kgs: Record<string, number>) =>
    Object.entries(kgs).map(([date, kg]) => ({ date, week: mondayOfDate(date), kg }));

  // 0.2 kg a week up of a mean 80.2 kg is 0.25% a week, inside build_muscle's +0.1 to +0.5%
  it("carries the verdict as of the week's Sunday, and says it in the Coach's sentence", () => {
    const summary = weekSummary(
      input({ weighIns: weighIns({ "2026-11-11": 80, "2026-11-18": 80.2, "2026-11-25": 80.4, "2026-12-02": 90 }) }),
    );
    expect(summary.goalCheck).toEqual({
      verdict: "on_track",
      wording: "On track",
      percentPerWeek: 0.25,
      targetRate: { min: 0.1, max: 0.5 },
    });
    expect(summary.coach.sentence).toBe("A quiet week, and on track: 0.25% up a week.");
  });

  it("leaves it out while one of the last 3 weeks has no Weigh-in", () => {
    const summary = weekSummary(input({ weighIns: weighIns({ "2026-11-11": 80, "2026-11-25": 80.4 }) }));
    expect(summary).not.toHaveProperty("goalCheck");
    expect(summary.coach.sentence).toBe("A quiet week.");
  });

  // Story 38: the weeks before have a Weigh-in each, but the week itself none
  it("leaves it out in a week with no Weigh-in of its own", () => {
    const summary = weekSummary(
      input({ weighIns: weighIns({ "2026-11-04": 80, "2026-11-11": 80.2, "2026-11-18": 80.4 }) }),
    );
    expect(summary).not.toHaveProperty("goalCheck");
  });
});

// Spec #226 stories 41, 54 and 55: a change of Goal starts a new count of 3 weeks
describe("weekSummary, the advice after a change of Goal", () => {
  // Holding at 80 kg from 28 October: slower than planned building muscle in each of the weeks of 9, 16 and 23
  // November, with food in range every day, on Measured TDEE's 2,500 kcal: 110% to 115% is 2,875, 2,880 kcal
  const weighIns = ["10-28", "11-04", "11-11", "11-18", "11-25"].map((day) => {
    const date = `2026-${day}`;
    return { date, week: mondayOfDate(date), kg: 80 };
  });
  const eaten = Object.fromEntries(days().map(({ date }) => [date, [2700, 160, 2700] as [number, number, number]]));
  const food = { today: "2026-11-30", firstLoggedDate: "2026-10-01", days: days(eaten) };
  const after = (goalChanges: GoalChange[]) =>
    weekSummary(
      input({ weighIns, food, advice: { foodBefore: [food, food], answered: [], startingKcal: 2500, goalChanges } }),
    );
  const from = "recomp" as const;

  it("offers a step when all 3 weeks are judged against the Goal since its change", () => {
    expect(after([]).offer).toMatchObject({ kind: "kcal_up", kcal: 2880 });
    expect(after([{ at: new Date("2026-11-04T12:00:00Z"), from }]).offer).toMatchObject({ kind: "kcal_up" });
  });

  // The week of 9 November is due at 6 pm on Sunday 15 November in Denver, 1 am on the 16th UTC: a change at that
  // moment is its own, and one a minute after isn't
  it("counts a week due before the change as none of the 3", () => {
    expect(after([{ at: new Date("2026-11-16T01:00:00Z"), from }]).offer).toMatchObject({ kind: "kcal_up" });
    expect(after([{ at: new Date("2026-11-16T01:01:00Z"), from }])).not.toHaveProperty("offer");
  });

  // The finding of GT3: the 2 weeks before were on track for recomp
  it("offers nothing, nor the Coach's line, on the week of the change", () => {
    const summary = after([{ at: new Date("2026-11-28T19:00:00Z"), from }]);

    expect(summary.goalCheck).toMatchObject({ verdict: "slower" });
    expect(summary).not.toHaveProperty("offer");
    expect(summary).not.toHaveProperty("offTrackLine");
  });

  // An offer acts on the Goal the user has now
  it("offers nothing once the Goal has changed since the week", () => {
    expect(after([{ at: new Date("2026-12-01T12:00:00Z"), from: "build_muscle" }])).not.toHaveProperty("offer");
  });
});

describe("weekSummary, the part first week", () => {
  // Spec #206 story 42: Wednesday 25 November at 10 pm in Denver, already Thursday in UTC, leaves 5 days of 7
  it("pro-rates the Workouts planned from the day the user onboarded in their timezone", () => {
    const summary = weekSummary(input({ onboardedAt: new Date("2026-11-26T05:00:00Z") }));
    expect(summary).toMatchObject({ partWeek: true, workouts: { done: 0, planned: 2 } });
  });

  it("plans at least one Workout when the user onboarded on the Sunday", () => {
    const summary = weekSummary(input({ onboardedAt: new Date("2026-11-29T18:00:00Z") }));
    expect(summary).toMatchObject({ partWeek: true, workouts: { done: 0, planned: 1 } });
  });

  // 11 pm on Monday 23 November in Denver, already Tuesday in UTC
  it("is a whole week when the user onboarded on its Monday in their timezone", () => {
    const summary = weekSummary(input({ onboardedAt: new Date("2026-11-24T06:00:00Z") }));
    expect(summary).toMatchObject({ partWeek: false, workouts: { done: 0, planned: 3 } });
  });
});

describe("weekSummary, the food averages", () => {
  // Targets of 2,600 and 2,800 kcal average 2,700, whose range is 2,570 to 2,840
  it("reads the daily average against the range of the logged days' average target", () => {
    const food = {
      today: "2026-11-30",
      firstLoggedDate: "2026-11-24",
      days: days({ "2026-11-24": [2500, 150, 2600], "2026-11-26": [2700, 170, 2800] }),
    };
    expect(weekSummary(input({ food })).kcal).toEqual({
      average: 2600,
      min: 2570,
      max: 2840,
      state: "in",
      days: [
        { date: "2026-11-24", kcal: 2500, state: "in" },
        { date: "2026-11-26", kcal: 2700, state: "in" },
      ],
    });
  });
});

// Spec #214 story 39: one line when Measured TDEE moved the kcal target that week, or started or stopped being used
describe("weekSummary, the targets change", () => {
  const value = (kcal: number) => ({ kind: "value", kcal }) as const;
  const notEnough = { kind: "not_enough_weigh_ins", weighIns: 3, needed: 4 } as const;
  const week = (measuredTdee: MeasuredTdee, previousStartingKcal: number, startingKcal: number) => ({
    measuredTdee,
    previousStartingKcal,
    startingKcal,
  });
  const targetsChange = (targets: WeekSummaryInput["targets"], goal: Goal = "recomp") =>
    weekSummary(input({ targets, goal })).targetsChange;

  it("says how far the kcal target moved towards a changed Measured TDEE", () => {
    expect(targetsChange({ week: week(value(2730), 2850, 2730), before: { measuredTdee: value(2850) } })).toEqual({
      why: "changed",
      changeKcal: -120,
      measuredTdee: value(2730),
      line: "Your targets went down 120 kcal: your data says you burn 2,730 a day.",
    });
  });

  it("moves the kcal target as the Goal sets it from the starting kcal", () => {
    // Building muscle is +10%: 2,860 to 3,025 rounds to 2,860 and 3,030
    expect(
      targetsChange({ week: week(value(3100), 2600, 2750), before: { measuredTdee: value(3100) } }, "build_muscle"),
    ).toMatchObject({ changeKcal: 170, line: "Your targets went up 170 kcal: your data says you burn 3,100 a day." });
  });

  it("says Measured TDEE started being used", () => {
    expect(targetsChange({ week: week(value(2850), 2600, 2750), before: { measuredTdee: notEnough } })).toEqual({
      why: "started",
      changeKcal: 150,
      measuredTdee: value(2850),
      line: "Your targets went up 150 kcal: your data says you burn 2,850 a day.",
    });
  });

  it("says it started even on the user's first week saved, or when the target didn't move", () => {
    expect(targetsChange({ week: week(value(2600), 2600, 2600), before: null })).toMatchObject({
      why: "started",
      changeKcal: 0,
      line: "Your targets now start from your data: it says you burn 2,600 a day.",
    });
  });

  it("says Measured TDEE stopped being used for want of data", () => {
    expect(targetsChange({ week: week(notEnough, 2850, 2700), before: { measuredTdee: value(2850) } })).toEqual({
      why: "stopped",
      changeKcal: -150,
      measuredTdee: notEnough,
      line: "Your targets went down 150 kcal, back towards your Activity Level's estimate: your Weigh-ins and food no longer say what you burn.",
    });
  });

  it("says Measured TDEE stopped being used for coming out too far from the estimate", () => {
    const ignored = { kind: "outside_guard", kcal: 1650, estimateKcal: 2400 } as const;
    expect(targetsChange({ week: week(ignored, 2400, 2400), before: { measuredTdee: value(2400) } })).toMatchObject({
      why: "stopped",
      changeKcal: 0,
      line: "Your targets are back on your Activity Level's estimate: your data gave 1,650 a day, too far from it to trust.",
    });
  });

  it("says the kcal target is still stepping back to the estimate", () => {
    expect(targetsChange({ week: week(notEnough, 2700, 2600), before: { measuredTdee: notEnough } })).toMatchObject({
      why: "back_to_estimate",
      changeKcal: -100,
      line: "Your targets went down 100 kcal, back towards your Activity Level's estimate.",
    });
  });

  it("is absent when nothing changed: no week saved, or the target held either way", () => {
    expect(targetsChange({ week: null, before: { measuredTdee: value(2850) } })).toBeUndefined();
    expect(
      targetsChange({ week: week(value(2850), 2850, 2850), before: { measuredTdee: value(2850) } }),
    ).toBeUndefined();
    expect(targetsChange({ week: week(notEnough, 2600, 2600), before: { measuredTdee: notEnough } })).toBeUndefined();
    expect(targetsChange({ week: week(notEnough, 2600, 2600), before: null })).toBeUndefined();
  });
});
