import type { WeightTrend } from "@fit/shared";
import { describe, expect, it } from "vitest";
import { weightTrendView } from "./weight-trend";

const trend: WeightTrend = {
  weighIns: [
    { date: "2026-09-02", week: "2026-08-31", kg: 80 },
    { date: "2026-09-09", week: "2026-09-07", kg: 79.4 },
    { date: "2026-10-07", week: "2026-10-05", kg: 78.8 },
  ],
  sinceFirstKg: -1.2,
  lastFourWeeksKg: -0.6,
};

const shown = (view: ReturnType<typeof weightTrendView>) => {
  if (view.kind !== "chart") throw new Error(`expected a chart, not ${view.kind}`);
  return view;
};

describe("the weight trend", () => {
  // Spec #214 story 16
  it("says what it needs with under 2 Weigh-ins", () => {
    const one = { weighIns: trend.weighIns.slice(0, 1), sinceFirstKg: null, lastFourWeeksKg: null };

    expect(weightTrendView(one, "kg", "all", "2026-10-07")).toEqual({
      kind: "empty",
      message: "Your trend shows after 2 Weigh-ins",
    });
    expect(weightTrendView({ ...one, weighIns: [] }, "kg", "all", "2026-10-07").kind).toBe("empty");
  });

  // Spec #214 stories 12 and 13
  it("headlines the change since the first Weigh-in and over the last 4 weeks, in the user's unit", () => {
    expect(shown(weightTrendView(trend, "kg", "all", "2026-10-07")).changes).toEqual([
      { big: "−1.2 kg", label: "since your first Weigh-in" },
      { big: "−0.6 kg", label: "over the last 4 weeks" },
    ]);
    expect(shown(weightTrendView(trend, "lb", "all", "2026-10-07")).changes).toEqual([
      { big: "−2.6 lb", label: "since your first Weigh-in" },
      { big: "−1.3 lb", label: "over the last 4 weeks" },
    ]);
  });

  it("leaves out the last 4 weeks until a Weigh-in is 4 weeks old", () => {
    const view = weightTrendView({ ...trend, sinceFirstKg: 0.5, lastFourWeeksKg: null }, "kg", "all", "2026-10-07");

    expect(shown(view).changes).toEqual([{ big: "+0.5 kg", label: "since your first Weigh-in" }]);
  });

  // Spec #214 stories 10, 13 and 14: a point for each Weigh-in, its weight in the user's unit when tapped
  it("plots each Weigh-in, with its date and weight to show when tapped", () => {
    const view = shown(weightTrendView(trend, "lb", "all", "2026-10-07"));

    expect(view.chart.points.map(({ id }) => id)).toEqual(["2026-08-31", "2026-09-07", "2026-10-05"]);
    expect(view.details["2026-09-07"]).toEqual({ weight: "175 lb", date: expect.stringContaining("9") });
    expect(view.chart.valueTicks.map(({ value }) => value)).toEqual([173, 174, 175, 176, 177]);
  });

  it("says so when the range has no Weigh-ins", () => {
    const view = shown(weightTrendView(trend, "kg", "3m", "2027-03-01"));

    expect(view.chart.points).toEqual([]);
    expect(view.noneInRange).toBe("No Weigh-ins in the last 3 months");
  });
});
