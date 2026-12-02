import type { WeightTrend } from "@fit/shared";
import { describe, expect, it } from "vitest";
import { weightTrendView } from "./weight-trend";

const trend: WeightTrend = {
  weighIns: [
    { date: "2026-09-02", week: "2026-08-31", kg: 80 },
    { date: "2026-09-09", week: "2026-09-07", kg: 79.4 },
    { date: "2026-10-07", week: "2026-10-05", kg: 78.8 },
  ],
  weeklyAverages: [
    { week: "2026-08-31", kg: 80 },
    { week: "2026-09-07", kg: 79.4 },
    { week: "2026-10-05", kg: 78.8 },
  ],
  sinceFirstKg: -1.2,
  lastFourWeeksKg: -0.6,
  targetBand: null,
};

const shown = (view: ReturnType<typeof weightTrendView>) => {
  if (view.kind !== "chart") throw new Error(`expected a chart, not ${view.kind}`);
  return view;
};

describe("the weight trend", () => {
  // Spec #214 story 16
  it("says what it needs with under 2 Weigh-ins", () => {
    const one = {
      weighIns: trend.weighIns.slice(0, 1),
      weeklyAverages: trend.weeklyAverages.slice(0, 1),
      sinceFirstKg: null,
      lastFourWeeksKg: null,
      targetBand: null,
    };

    expect(weightTrendView(one, "kg", "all", "2026-10-07")).toEqual({
      kind: "empty",
      message: "Your trend shows after 2 Weigh-ins",
    });
    expect(weightTrendView({ ...one, weighIns: [] }, "kg", "all", "2026-10-07").kind).toBe("empty");
  });

  // Spec #214 stories 12 and 13, #226 story 10: the changes are the weekly averages'
  it("headlines the change since the first week and over the last 4 weeks, in the user's unit", () => {
    expect(shown(weightTrendView(trend, "kg", "all", "2026-10-07")).changes).toEqual([
      { big: "−1.2 kg", label: "since your first week" },
      { big: "−0.6 kg", label: "over the last 4 weeks" },
    ]);
    expect(shown(weightTrendView(trend, "lb", "all", "2026-10-07")).changes).toEqual([
      { big: "−2.6 lb", label: "since your first week" },
      { big: "−1.3 lb", label: "over the last 4 weeks" },
    ]);
  });

  it("leaves out the last 4 weeks until a Weigh-in is 4 weeks old", () => {
    const view = weightTrendView({ ...trend, sinceFirstKg: 0.5, lastFourWeeksKg: null }, "kg", "all", "2026-10-07");

    expect(shown(view).changes).toEqual([{ big: "+0.5 kg", label: "since your first week" }]);
  });

  // Spec #214 stories 13 and 14, #226 story 9: a dot for each Weigh-in, its weight in the user's unit when tapped
  it("plots each Weigh-in, with its date and weight to show when tapped", () => {
    const view = shown(weightTrendView(trend, "lb", "all", "2026-10-07"));

    expect(view.chart.points.map(({ id }) => id)).toEqual(["2026-09-02", "2026-09-09", "2026-10-07"]);
    expect(view.details["2026-09-09"]).toEqual({ weight: "175 lb", date: expect.stringContaining("9") });
    expect(view.chart.valueTicks.map(({ value }) => value)).toEqual([173, 174, 175, 176, 177]);
  });

  // Spec #226 story 9: daily swings show as dots, the trend as a line through each week's average, drawn at the middle
  // of its Weigh-ins' days
  it("draws its line through the weekly averages, at the middle of each week's Weigh-ins", () => {
    const daily: WeightTrend = {
      weighIns: [
        { date: "2026-09-01", week: "2026-08-31", kg: 80.4 },
        { date: "2026-09-05", week: "2026-08-31", kg: 79.6 },
        { date: "2026-09-08", week: "2026-09-07", kg: 79 },
      ],
      weeklyAverages: [
        { week: "2026-08-31", kg: 80 },
        { week: "2026-09-07", kg: 79 },
      ],
      sinceFirstKg: -1,
      lastFourWeeksKg: null,
      targetBand: null,
    };

    const view = shown(weightTrendView(daily, "kg", "all", "2026-09-11"));

    expect(view.chart.points.map(({ id }) => id)).toEqual(["2026-09-01", "2026-09-05", "2026-09-08"]);
    expect(view.chart.joinsPoints).toBe(false);
    // 1 to 11 September: 3 September, the middle of 1 and 5, and 8 September. The axis runs 79 to 80.5
    expect(view.chart.trend).toEqual([
      { x: 0.2, y: expect.closeTo(2 / 3) },
      { x: 0.7, y: 0 },
    ]);
  });

  // Spec #226 story 11: the Target Rate over the 4 weeks to the latest Weigh-in, in the user's unit
  it("draws the Target Rate band in the user's unit", () => {
    const banded = {
      ...trend,
      // 0.5 to 1 kg a week down from 80 kg on 9 September, to 7 October: 76 to 78 kg
      targetBand: { from: "2026-09-09", kg: 80, kgPerWeek: { min: -1, max: -0.5 } },
    };

    const kg = shown(weightTrendView(banded, "kg", "all", "2026-10-07")).chart;
    // 2 September to 7 October is 35 days; the axis runs 76 to 80
    expect(kg.slopedBand).toEqual([
      { x: 0.2, y: 1 },
      { x: 1, y: 0 },
      { x: 1, y: 0.5 },
      { x: 0.2, y: 1 },
    ]);
    expect(shown(weightTrendView(trend, "kg", "all", "2026-10-07")).chart.slopedBand).toEqual([]);
    // 76 kg is 167.6 lb, the bottom of an axis from 167.5
    expect(shown(weightTrendView(banded, "lb", "all", "2026-10-07")).chart.valueTicks[0]!.value).toBe(167.5);
  });

  it("says so when the range has no Weigh-ins", () => {
    const view = shown(weightTrendView(trend, "kg", "3m", "2027-03-01"));

    expect(view.chart.points).toEqual([]);
    expect(view.noneInRange).toBe("No Weigh-ins in the last 3 months");
  });
});
