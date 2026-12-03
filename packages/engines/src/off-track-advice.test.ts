import type { GoalCheck, MeasureChange, WeekKcal } from "@fit/shared";
import { describe, expect, it } from "vitest";
import { type OffTrackContext, offTrackAdvice, type OffTrackWeek } from "./off-track-advice";

type RangeName = "below" | "in" | "over";

// A week's kcal: its average's state and its logged days' states, 7 logged days in range unless given
function kcal(state: RangeName, days: RangeName[] = Array(7).fill("in")): WeekKcal {
  return {
    average: 2000,
    min: 1900,
    max: 2100,
    state,
    days: days.map((dayState, i) => ({ date: `2026-11-0${i + 1}`, kcal: 2000, state: dayState })),
  };
}

// A Goal Check verdict at a weight rate; the verdict and wording aren't what the advice reads
const check = (
  percentPerWeek: number,
  signals: { waist?: MeasureChange; bodyFat?: MeasureChange } = {},
): Extract<GoalCheck, { state: "verdict" }> => ({
  state: "verdict",
  verdict: "on_track",
  wording: "",
  percentPerWeek,
  targetRate: { min: -1, max: -0.5 },
  ...signals,
});

const MONDAYS = ["2026-11-02", "2026-11-09", "2026-11-16"];

// Three weeks to 22 November, each at this rate with food in range on all 7 days
const weeks = (rates: (number | null)[], food: (WeekKcal | undefined)[] = [kcal("in"), kcal("in"), kcal("in")]) =>
  rates.map((rate, i): OffTrackWeek => ({
    monday: MONDAYS[i]!,
    goalCheck: rate === null ? null : check(rate),
    kcal: food[i],
  }));

// Losing fat at the Goal's 80%, with targets from Measured TDEE's 2,800 kcal
const LOSING: OffTrackContext = { goal: "lose_fat", kcalPercent: 80, startingKcal: 2800, unit: "kg" };

describe("offTrackAdvice", () => {
  // Spec #226 story 42. 2,800 × 75% = 2,100 kcal
  it("offers to lower the calories a step after 3 weeks slower than planned, food in range, on Measured TDEE", () => {
    expect(offTrackAdvice(weeks([-0.2, -0.3, -0.1]), LOSING)).toEqual({
      kind: "offer",
      offer: "kcal_down",
      kcalPercent: { from: 80, to: 75 },
      kcal: 2100,
      line: "You've hit your calories and lost slower than planned for 3 weeks. Lower your target by 5%, to 2,100 kcal a day from tomorrow?",
    });
  });

  // Story 43. 2,800 × 85% = 2,380 kcal
  it("offers to raise them when losing fat faster than planned", () => {
    expect(offTrackAdvice(weeks([-1.2, -1.1, -1.3]), LOSING)).toEqual({
      kind: "offer",
      offer: "kcal_up",
      kcalPercent: { from: 80, to: 85 },
      kcal: 2380,
      line: "You've hit your calories and lost faster than planned for 3 weeks. Raise your target by 5%, to 2,380 kcal a day from tomorrow?",
    });
  });

  it("offers to lower them when going the wrong way, and steps from an earlier step", () => {
    expect(offTrackAdvice(weeks([0.4, 0.3, 0.5]), { ...LOSING, kcalPercent: 75 })).toMatchObject({
      offer: "kcal_down",
      kcalPercent: { from: 75, to: 70 },
      line: "You've hit your calories and gained weight for 3 weeks. Lower your target by 5%, to 1,960 kcal a day from tomorrow?",
    });
  });

  // Building muscle at 110% of 2,800: slower raises to 115% (3,220), faster lowers to 105% (2,940)
  it.each([
    [
      [0.05, 0.0, 0.08],
      "kcal_up",
      115,
      "gained slower than planned",
      "Raise your target by 5%, to 3,220 kcal a day from tomorrow?",
    ],
    [
      [0.6, 0.7, 0.6],
      "kcal_down",
      105,
      "gained faster than planned",
      "Lower your target by 5%, to 2,940 kcal a day from tomorrow?",
    ],
    [[-0.3, -0.4, -0.3], "kcal_up", 115, "lost weight", "Raise your target by 5%, to 3,220 kcal a day from tomorrow?"],
  ])("building muscle at %j a week, offers %s to %s%%", (rates, offer, to, trend, ask) => {
    const building = { ...LOSING, goal: "build_muscle" as const, kcalPercent: 110 };

    expect(offTrackAdvice(weeks(rates), building)).toMatchObject({
      offer,
      kcalPercent: { from: 110, to },
      line: `You've hit your calories and ${trend} for 3 weeks. ${ask}`,
    });
  });

  // Recomp's band is ±0.25%: gaining past it lowers to 95% (2,660), losing past it raises to 105% (2,940)
  it.each([
    [[0.3, 0.4, 0.3], "kcal_down", 95, "gained weight"],
    [[-0.3, -0.4, -0.3], "kcal_up", 105, "lost weight"],
  ])("on recomp at %j a week, offers %s to %s%%", (rates, offer, to, trend) => {
    const recomp = { ...LOSING, goal: "recomp" as const, kcalPercent: 100 };

    expect(offTrackAdvice(weeks(rates), recomp)).toMatchObject({
      offer,
      kcalPercent: { from: 100, to },
      line: expect.stringContaining(`and ${trend} for 3 weeks`),
    });
  });

  // Story 44
  it("waits for Measured TDEE before offering anything", () => {
    expect(offTrackAdvice(weeks([-0.2, -0.3, -0.1]), { ...LOSING, startingKcal: undefined })).toEqual({
      kind: "line",
      line: "Your Daily Targets will correct themselves once there's 4 weeks of data.",
    });
  });

  // Story 45: in range on average in only 1 of the 3 weeks; 4 + 5 + 1 days over of 21
  it("says the food is where to look when the kcal weren't in range, and offers nothing", () => {
    const over = (n: number): RangeName[] => [...Array(n).fill("over"), ...Array(7 - n).fill("in")];
    const food = [kcal("over", over(4)), kcal("over", over(5)), kcal("in", over(1))];

    expect(offTrackAdvice(weeks([-0.2, -0.3, -0.1], food), LOSING)).toEqual({
      kind: "line",
      line: "You were over your calories on 10 days in 21. The plan holds; the food is where to look.",
    });
  });

  it("says under when the kcal were short", () => {
    const under: RangeName[] = ["below", "below", "below", "in", "in", "in", "in"];
    const food = [kcal("below", under), kcal("below", under), kcal("in")];

    expect(offTrackAdvice(weeks([-1.2, -1.1, -1.3], food), LOSING)).toMatchObject({
      line: "You were under your calories on 6 days in 21. The plan holds; the food is where to look.",
    });
  });

  it("counts 2 weeks in range of the 3 as in range", () => {
    const food = [kcal("over"), kcal("in"), kcal("in")];

    expect(offTrackAdvice(weeks([-0.2, -0.3, -0.1], food), LOSING)).toMatchObject({ kind: "offer" });
  });

  // Story 46: food on 80% of the 21 days is 16.8, so 17 days offer and 16 don't
  it("asks for more food logged under 80% of the days, before anything else", () => {
    const logged = (n: number) => kcal("over", Array(n).fill("over"));
    const unlogged = { ...LOSING, startingKcal: undefined };

    expect(offTrackAdvice(weeks([-0.2, -0.3, -0.1], [logged(7), logged(7), logged(2)]), unlogged)).toEqual({
      kind: "line",
      line: "Log more of your food so the Coach can tell why.",
    });
    expect(offTrackAdvice(weeks([-0.2, -0.3, -0.1], [logged(7), logged(7), undefined]), LOSING)).toMatchObject({
      line: "Log more of your food so the Coach can tell why.",
    });
    const inRange = (n: number) => kcal("in", Array(n).fill("in"));
    expect(offTrackAdvice(weeks([-0.2, -0.3, -0.1], [inRange(7), inRange(7), inRange(3)]), LOSING)).toMatchObject({
      kind: "offer",
    });
  });

  // Story 51: lose_fat steps between 70% and 90%
  it("offers no step past the Goal's bounds, and says so", () => {
    expect(offTrackAdvice(weeks([-0.2, -0.3, -0.1]), { ...LOSING, kcalPercent: 70 })).toEqual({
      kind: "line",
      line: "Your calories are at 70% of maintenance, as low as the Coach sets them for your Goal.",
    });
    expect(offTrackAdvice(weeks([-1.2, -1.1, -1.3]), { ...LOSING, kcalPercent: 90 })).toEqual({
      kind: "line",
      line: "Your calories are at 90% of maintenance, as high as the Coach sets them for your Goal.",
    });
    // build_muscle's lowest is 103%: 105% can't step down to 100%
    const building = { ...LOSING, goal: "build_muscle" as const, kcalPercent: 105 };
    expect(offTrackAdvice(weeks([0.6, 0.7, 0.6]), building)).toMatchObject({ kind: "line" });
  });

  // Story 47: weight steady on recomp, the Waist or Body Fat going up all 3 weeks
  describe("on recomp with weight steady", () => {
    const RECOMP: OffTrackContext = { ...LOSING, goal: "recomp", kcalPercent: 100 };
    const up = (change: number): MeasureChange => ({ direction: "up", change });
    const steadyWeeks = (signals: { waist?: MeasureChange; bodyFat?: MeasureChange }[]) =>
      signals.map((signal, i): OffTrackWeek => ({
        monday: MONDAYS[i]!,
        goalCheck: { ...check(0.1, signal), verdict: signal.waist || signal.bodyFat ? "wrong_way" : "on_track" },
        kcal: kcal("in"),
      }));

    it("gives a line, never an offer, when the Waist goes up", () => {
      const waist = { waist: up(1) };

      expect(offTrackAdvice(steadyWeeks([waist, waist, waist]), RECOMP)).toEqual({
        kind: "line",
        line: "Waist up 1 cm over 4 weeks with weight steady: keep protein in range and the Workouts coming.",
      });
    });

    // 2.54 cm is 1 in
    it("names both when both go up, the Waist in the user's unit", () => {
      const both = { waist: up(2.54), bodyFat: up(1.23) };

      expect(offTrackAdvice(steadyWeeks([both, both, both]), { ...RECOMP, unit: "lb" })).toMatchObject({
        line: "Waist up 1 in and Body Fat up 1.2% over 4 weeks with weight steady: keep protein in range and the Workouts coming.",
      });
    });

    it("gives nothing until it's 3 weeks", () => {
      expect(offTrackAdvice(steadyWeeks([{}, { waist: up(1) }, { waist: up(1) }]), RECOMP)).toBeNull();
    });
  });

  // Stories 49 and 54: answering an offer, either way, starts a new count of 3 weeks
  describe("after an offer was answered", () => {
    const later = ["2026-11-23", "2026-11-30", "2026-12-07"];
    const offTrack = (mondays: string[]) =>
      mondays.map((monday): OffTrackWeek => ({ monday, goalCheck: check(-0.2), kcal: kcal("in") }));

    it("waits for 3 weeks after the answered week", () => {
      const answered = { ...LOSING, lastAnswered: "2026-11-16" };

      expect(offTrackAdvice(offTrack([...MONDAYS.slice(1), later[0]!]), answered)).toBeNull();
      expect(offTrackAdvice(offTrack([MONDAYS[2]!, ...later.slice(0, 2)]), answered)).toBeNull();
      expect(offTrackAdvice(offTrack(later), answered)).toMatchObject({ kind: "offer" });
    });

    // The wait holds back only the offer: the Coach still says why
    it("still gives the Coach's line while it waits", () => {
      const answered = { ...LOSING, startingKcal: undefined, lastAnswered: "2026-11-09" };

      expect(offTrackAdvice(offTrack(MONDAYS), answered)).toEqual({
        kind: "line",
        line: "Your Daily Targets will correct themselves once there's 4 weeks of data.",
      });
    });
  });

  // Each week's verdict is the one its own Week Summary shows: losing 0.7% a week is on track for lose_fat and going the
  // wrong way for recomp
  describe("after a change of Goal", () => {
    const RECOMP: OffTrackContext = { ...LOSING, goal: "recomp", kcalPercent: 100 };

    it("judges each week against its own Goal", () => {
      const judged = weeks([-0.7, -0.7, -0.7]).map((week, i): OffTrackWeek => ({
        ...week,
        goal: i < 2 ? "lose_fat" : "recomp",
      }));

      expect(offTrackAdvice(judged, RECOMP)).toBeNull();
    });

    // Story 55: a new Goal starts a new count, holding back the Coach's lines as well as the offer
    it("gives nothing until 3 weeks are judged against the new Goal", () => {
      const sinceLast = { ...RECOMP, goalFrom: MONDAYS[2] };
      const sinceFirst = { ...RECOMP, goalFrom: MONDAYS[0] };

      expect(offTrackAdvice(weeks([-0.7, -0.7, -0.7]), sinceLast)).toBeNull();
      expect(offTrackAdvice(weeks([-0.7, -0.7, -0.7]), { ...sinceLast, startingKcal: undefined })).toBeNull();
      expect(offTrackAdvice(weeks([-0.7, -0.7, -0.7]), sinceFirst)).toMatchObject({ kind: "offer" });
    });
  });

  it("gives nothing when the weeks are off track different ways", () => {
    expect(offTrackAdvice(weeks([-0.2, 0.4, -0.2]), LOSING)).toBeNull();
  });

  // Gaining and losing past recomp's band are both the wrong way, but not the same way
  it("gives nothing when the weeks go the wrong way in different directions", () => {
    const recomp = { ...LOSING, goal: "recomp" as const, kcalPercent: 100 };

    expect(offTrackAdvice(weeks([0.3, -0.4, 0.3]), recomp)).toBeNull();
  });

  it("gives nothing after only 2 weeks off track", () => {
    expect(offTrackAdvice(weeks([-0.7, -0.3, -0.1]), LOSING)).toBeNull();
    expect(offTrackAdvice(weeks([null, -0.3, -0.1]), LOSING)).toBeNull();
    expect(offTrackAdvice(weeks([-0.3, -0.1]).slice(0, 2), LOSING)).toBeNull();
  });
});
